// sincronizador.ts — núcleo do ARA 601 Sincronizador de Arquivos.
//
// Varredura recursiva real de pastas LOCAIS gerando manifestos
// (caminho relativo, tamanho, SHA-256, mtime), comparação de dois
// manifestos (com base opcional de três vias), plano determinístico
// de sincronização e aplicação real apenas entre pastas locais
// indicadas pelo usuário. Nenhuma conexão de nuvem é feita ou
// fingida: uma pasta de nuvem só entra se já estiver montada
// localmente pelo próprio usuário. Credenciais nunca são pedidas
// nem gravadas; segredos que apareçam em texto são mascarados.

import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  utimesSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

export class ErroSync extends Error {}

export interface Entrada {
  caminho: string;
  tamanho: number;
  sha256: string;
  mtime: string; // ISO 8601 UTC
}

export interface Manifesto {
  versao: 1;
  rotulo: string;
  arquivos: Entrada[];
}

export type Estrategia = "espelho" | "mais-novo" | "manual";

export type TipoAcao =
  | "igual"
  | "copiar-a-para-b"
  | "copiar-b-para-a"
  | "atualizar-b"
  | "atualizar-a"
  | "excluir-a"
  | "excluir-b"
  | "conflito";

export interface Acao {
  caminho: string;
  tipo: TipoAcao;
  motivo: string;
  tamanhoA: number | null;
  tamanhoB: number | null;
}

export interface Estatisticas {
  arquivosA: number;
  arquivosB: number;
  bytesA: number;
  bytesB: number;
  caminhos: number;
  iguais: number;
  diferentes: number;
  soEmA: number;
  soEmB: number;
  conflitos: number;
  acoes: number;
  bytesACopiar: number;
}

export interface Plano {
  estrategia: Estrategia;
  comBase: boolean;
  acoes: Acao[];
  estatisticas: Estatisticas;
}

export const ESTRATEGIAS: Estrategia[] = ["espelho", "mais-novo", "manual"];

export function validarEstrategia(v: unknown): Estrategia {
  if (v === "espelho" || v === "mais-novo" || v === "manual") return v;
  throw new ErroSync(
    `estratégia inválida: ${String(v)} (use espelho, mais-novo ou manual)`,
  );
}

/** Mascara segredos em texto livre: token=..., Bearer ..., senha: ... */
export function mascararSegredos(texto: string): string {
  return texto
    .replace(
      /\b(token|senha|password|passwd|api[_-]?key|secret|credencial)\b(\s*[:=]\s*)(\S+)/gi,
      (_m, chave: string, sep2: string, valor: string) =>
        `${chave}${sep2}••••${valor.slice(-4)}`,
    )
    .replace(/\bBearer\s+(\S+)/gi, (_m, valor: string) => `Bearer ••••${valor.slice(-4)}`);
}

export function formatarBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const unidades = ["KiB", "MiB", "GiB", "TiB"];
  let v = n;
  let i = -1;
  while (v >= 1024 && i < unidades.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 100 ? 0 : 1).replace(".", ",")} ${unidades[i]}`;
}

function caminhoSeguro(caminho: unknown): string {
  if (typeof caminho !== "string" || caminho.length === 0) {
    throw new ErroSync("caminho vazio ou não textual no manifesto");
  }
  const normal = caminho.replace(/\\/g, "/");
  if (
    normal.startsWith("/") ||
    normal.split("/").some((p) => p === ".." || p === "" || p === ".")
  ) {
    throw new ErroSync(`caminho inseguro no manifesto: ${mascararSegredos(caminho)}`);
  }
  return normal;
}

export function validarManifesto(dados: unknown, rotuloPadrao = "manifesto"): Manifesto {
  if (typeof dados !== "object" || dados === null) {
    throw new ErroSync("manifesto não é um objeto JSON");
  }
  const d = dados as Record<string, unknown>;
  if (d.versao !== undefined && d.versao !== 1) {
    throw new ErroSync(`versão de manifesto não suportada: ${String(d.versao)}`);
  }
  if (!Array.isArray(d.arquivos)) {
    throw new ErroSync('manifesto sem lista "arquivos"');
  }
  const vistos = new Set<string>();
  const arquivos: Entrada[] = d.arquivos.map((bruta, i) => {
    if (typeof bruta !== "object" || bruta === null) {
      throw new ErroSync(`arquivos[${i}] não é um objeto`);
    }
    const e = bruta as Record<string, unknown>;
    const caminho = caminhoSeguro(e.caminho);
    if (vistos.has(caminho)) throw new ErroSync(`caminho duplicado: ${caminho}`);
    vistos.add(caminho);
    if (
      typeof e.tamanho !== "number" ||
      !Number.isInteger(e.tamanho) ||
      e.tamanho < 0
    ) {
      throw new ErroSync(`tamanho inválido em ${caminho}`);
    }
    if (typeof e.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(e.sha256)) {
      throw new ErroSync(`sha256 inválido em ${caminho} (esperado hex de 64)`);
    }
    if (typeof e.mtime !== "string" || Number.isNaN(Date.parse(e.mtime))) {
      throw new ErroSync(`mtime inválido em ${caminho}`);
    }
    return {
      caminho,
      tamanho: e.tamanho,
      sha256: e.sha256,
      mtime: new Date(e.mtime).toISOString(),
    };
  });
  arquivos.sort((x, y) => (x.caminho < y.caminho ? -1 : 1));
  return {
    versao: 1,
    rotulo: typeof d.rotulo === "string" && d.rotulo ? d.rotulo : rotuloPadrao,
    arquivos,
  };
}

export function lerManifestoArquivo(caminho: string): Manifesto {
  let texto: string;
  try {
    texto = readFileSync(caminho, "utf8");
  } catch {
    throw new ErroSync(`não consegui ler o manifesto: ${mascararSegredos(caminho)}`);
  }
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    throw new ErroSync(`manifesto não é JSON válido: ${mascararSegredos(caminho)}`);
  }
  return validarManifesto(dados, caminho);
}

/** Varredura recursiva real. Links simbólicos são ignorados (nunca seguidos). */
export function varrerPasta(pasta: string, rotulo?: string): Manifesto {
  const raiz = resolve(pasta);
  let st;
  try {
    st = statSync(raiz);
  } catch {
    throw new ErroSync(`pasta não encontrada: ${mascararSegredos(pasta)}`);
  }
  if (!st.isDirectory()) throw new ErroSync(`não é uma pasta: ${mascararSegredos(pasta)}`);
  const arquivos: Entrada[] = [];
  const andar = (dir: string): void => {
    const itens = readdirSync(dir, { withFileTypes: true }).sort((x, y) =>
      x.name < y.name ? -1 : 1,
    );
    for (const item of itens) {
      const completo = join(dir, item.name);
      if (item.isSymbolicLink()) continue;
      if (item.isDirectory()) andar(completo);
      else if (item.isFile()) {
        const info = statSync(completo);
        const sha256 = createHash("sha256").update(readFileSync(completo)).digest("hex");
        arquivos.push({
          caminho: relative(raiz, completo).split(sep).join("/"),
          tamanho: info.size,
          sha256,
          mtime: info.mtime.toISOString(),
        });
      }
    }
  };
  andar(raiz);
  arquivos.sort((x, y) => (x.caminho < y.caminho ? -1 : 1));
  return { versao: 1, rotulo: rotulo ?? raiz, arquivos };
}

/** Aceita pasta local ou arquivo .json de manifesto. */
export function carregarLado(caminho: string): Manifesto {
  if (existsSync(caminho) && statSync(caminho).isDirectory()) {
    return varrerPasta(caminho);
  }
  return lerManifestoArquivo(caminho);
}

function mapa(m: Manifesto): Map<string, Entrada> {
  return new Map(m.arquivos.map((e) => [e.caminho, e]));
}

function decidir(
  caminho: string,
  a: Entrada | undefined,
  b: Entrada | undefined,
  base: Entrada | undefined,
  estrategia: Estrategia,
  comBase: boolean,
): Acao {
  const mk = (tipo: TipoAcao, motivo: string): Acao => ({
    caminho,
    tipo,
    motivo,
    tamanhoA: a?.tamanho ?? null,
    tamanhoB: b?.tamanho ?? null,
  });
  if (a && b && a.sha256 === b.sha256) return mk("igual", "mesmo SHA-256 nos dois lados");

  if (estrategia === "espelho") {
    // A (origem) vence sempre; a base é ignorada de propósito.
    if (a && !b) return mk("copiar-a-para-b", "só existe em A; espelho copia para B");
    if (!a && b) return mk("excluir-b", "só existe em B; espelho de A apaga em B");
    return mk("atualizar-b", "conteúdo difere; no espelho, A vence");
  }

  if (comBase) {
    // Três vias: a base diz quem mudou desde a última sincronização.
    const mudouA = (a?.sha256 ?? null) !== (base?.sha256 ?? null);
    const mudouB = (b?.sha256 ?? null) !== (base?.sha256 ?? null);
    if (mudouA && mudouB) {
      if (!a || !b) return mk("conflito", "apagado num lado e modificado no outro");
      return mk("conflito", "os dois lados mudaram desde a base, para conteúdos diferentes");
    }
    if (mudouA) {
      if (!a) return mk("excluir-b", "apagado em A desde a base; B não mudou");
      if (!b && !base) return mk("copiar-a-para-b", "novo em A desde a base");
      return mk("atualizar-b", "só A mudou desde a base");
    }
    if (mudouB) {
      if (!b) return mk("excluir-a", "apagado em B desde a base; A não mudou");
      if (!a && !base) return mk("copiar-b-para-a", "novo em B desde a base");
      return mk("atualizar-a", "só B mudou desde a base");
    }
    return mk("igual", "sem mudança desde a base");
  }

  // Sem base: só-num-lado copia para o outro; divergência não tem
  // autor conhecido — manual lista como conflito, mais-novo usa mtime.
  if (a && !b) return mk("copiar-a-para-b", "só existe em A");
  if (!a && b) return mk("copiar-b-para-a", "só existe em B");
  if (estrategia === "manual") {
    return mk("conflito", "conteúdo difere e não há base para dizer quem mudou");
  }
  const ta = Date.parse(a!.mtime);
  const tb = Date.parse(b!.mtime);
  if (ta > tb) return mk("atualizar-b", "A é mais novo (mtime)");
  if (tb > ta) return mk("atualizar-a", "B é mais novo (mtime)");
  return mk("conflito", "conteúdo difere com o mesmo mtime nos dois lados");
}

export function comparar(
  a: Manifesto,
  b: Manifesto,
  estrategia: Estrategia = "manual",
  base?: Manifesto,
): Plano {
  const ma = mapa(a);
  const mb = mapa(b);
  const mBase = base ? mapa(base) : new Map<string, Entrada>();
  const caminhos = [...new Set([...ma.keys(), ...mb.keys(), ...mBase.keys()])].sort();
  const acoes = caminhos.map((c) =>
    decidir(c, ma.get(c), mb.get(c), mBase.get(c), estrategia, base !== undefined),
  );
  const bytesACopiar = acoes.reduce((soma, ac) => {
    if (ac.tipo === "copiar-a-para-b" || ac.tipo === "atualizar-b") {
      return soma + (ac.tamanhoA ?? 0);
    }
    if (ac.tipo === "copiar-b-para-a" || ac.tipo === "atualizar-a") {
      return soma + (ac.tamanhoB ?? 0);
    }
    return soma;
  }, 0);
  const estatisticas: Estatisticas = {
    arquivosA: a.arquivos.length,
    arquivosB: b.arquivos.length,
    bytesA: a.arquivos.reduce((s, e) => s + e.tamanho, 0),
    bytesB: b.arquivos.reduce((s, e) => s + e.tamanho, 0),
    caminhos: caminhos.length,
    iguais: acoes.filter((x) => x.tipo === "igual").length,
    diferentes: caminhos.filter((c) => {
      const ea = ma.get(c);
      const eb = mb.get(c);
      return ea && eb && ea.sha256 !== eb.sha256;
    }).length,
    soEmA: caminhos.filter((c) => ma.has(c) && !mb.has(c)).length,
    soEmB: caminhos.filter((c) => !ma.has(c) && mb.has(c)).length,
    conflitos: acoes.filter((x) => x.tipo === "conflito").length,
    acoes: acoes.filter((x) => x.tipo !== "igual" && x.tipo !== "conflito").length,
    bytesACopiar,
  };
  return { estrategia, comBase: base !== undefined, acoes, estatisticas };
}

export interface ResultadoAplicacao {
  copiados: number;
  atualizados: number;
  excluidos: number;
  conflitosIgnorados: number;
  bytesCopiados: number;
}

function dentroDe(raiz: string, caminhoRel: string): string {
  const alvo = resolve(raiz, ...caminhoRel.split("/"));
  if (alvo !== raiz && !alvo.startsWith(raiz + sep)) {
    throw new ErroSync(`caminho escaparia da pasta: ${caminhoRel}`);
  }
  return alvo;
}

function copiarVerificando(origem: string, destino: string, esperado: Entrada): void {
  mkdirSync(dirname(destino), { recursive: true });
  copyFileSync(origem, destino);
  const sha = createHash("sha256").update(readFileSync(destino)).digest("hex");
  if (sha !== esperado.sha256) {
    throw new ErroSync(`cópia não conferiu no SHA-256: ${esperado.caminho}`);
  }
  const quando = new Date(esperado.mtime);
  utimesSync(destino, quando, quando);
}

/**
 * Aplica o plano entre duas pastas LOCAIS. Conflitos nunca são
 * tocados. Recusa pastas iguais ou uma dentro da outra.
 */
export function aplicarPlano(
  pastaA: string,
  pastaB: string,
  plano: Plano,
  manifestoA: Manifesto,
  manifestoB: Manifesto,
): ResultadoAplicacao {
  const raizA = realpathSync(resolve(pastaA));
  const raizB = realpathSync(resolve(pastaB));
  if (raizA === raizB) throw new ErroSync("origem e destino são a mesma pasta");
  if (raizA.startsWith(raizB + sep) || raizB.startsWith(raizA + sep)) {
    throw new ErroSync("uma pasta está dentro da outra; sincronização recusada");
  }
  const ma = mapa(manifestoA);
  const mb = mapa(manifestoB);
  const r: ResultadoAplicacao = {
    copiados: 0,
    atualizados: 0,
    excluidos: 0,
    conflitosIgnorados: 0,
    bytesCopiados: 0,
  };
  for (const acao of plano.acoes) {
    switch (acao.tipo) {
      case "igual":
        break;
      case "conflito":
        r.conflitosIgnorados++;
        break;
      case "copiar-a-para-b":
      case "atualizar-b": {
        const e = ma.get(acao.caminho)!;
        copiarVerificando(dentroDe(raizA, acao.caminho), dentroDe(raizB, acao.caminho), e);
        if (acao.tipo === "copiar-a-para-b") r.copiados++;
        else r.atualizados++;
        r.bytesCopiados += e.tamanho;
        break;
      }
      case "copiar-b-para-a":
      case "atualizar-a": {
        const e = mb.get(acao.caminho)!;
        copiarVerificando(dentroDe(raizB, acao.caminho), dentroDe(raizA, acao.caminho), e);
        if (acao.tipo === "copiar-b-para-a") r.copiados++;
        else r.atualizados++;
        r.bytesCopiados += e.tamanho;
        break;
      }
      case "excluir-a":
        rmSync(dentroDe(raizA, acao.caminho), { force: true });
        r.excluidos++;
        break;
      case "excluir-b":
        rmSync(dentroDe(raizB, acao.caminho), { force: true });
        r.excluidos++;
        break;
    }
  }
  return r;
}

export const ROTULO_ACAO: Record<TipoAcao, string> = {
  igual: "igual",
  "copiar-a-para-b": "copiar A → B",
  "copiar-b-para-a": "copiar B → A",
  "atualizar-b": "atualizar B (A vence)",
  "atualizar-a": "atualizar A (B vence)",
  "excluir-a": "excluir de A",
  "excluir-b": "excluir de B",
  conflito: "CONFLITO",
};
