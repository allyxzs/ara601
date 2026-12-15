// main.ts — CLI do ARA 601 Sincronizador de Arquivos.
//
//   bin/ara601 demo [--json]
//   bin/ara601 manifesto <pasta> [--saida arq.json] [--rotulo nome]
//   bin/ara601 comparar <a> <b> [--base arq.json] [--estrategia e] [--json]
//   bin/ara601 sincronizar <origem> <destino> [--aplicar]
//                [--estrategia espelho|mais-novo|manual] [--base arq.json]
//   bin/ara601 grafico [arquivo]
//   bin/ara601 serve [--porta 6010]
//
// <a>/<b> podem ser pastas locais ou manifestos .json. sincronizar é
// dry-run por padrão: só copia de verdade com --aplicar, e apenas
// entre pastas locais indicadas. Nuvem só se já montada localmente;
// credenciais nunca são pedidas nem gravadas.

import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { executarDemo, relatorioDemo } from "./demo.ts";
import { gerarGrafico } from "./grafico.ts";
import { servir, PORTA_PADRAO, VERSAO } from "./servidor.ts";
import {
  aplicarPlano,
  carregarLado,
  comparar,
  formatarBytes,
  lerManifestoArquivo,
  mascararSegredos,
  validarEstrategia,
  varrerPasta,
  ErroSync,
  ROTULO_ACAO,
} from "./sincronizador.ts";
import type { Plano } from "./sincronizador.ts";

export { VERSAO };

const AJUDA = `ARA 601 · Sincronizador de Arquivos ${VERSAO}
Dois armários, fichas espelhadas: nada sai desta máquina.

Pastas espelhadas entre dispositivos e nuvens — do jeito local e
privado: o 601 varre pastas LOCAIS, gera manifestos (caminho,
tamanho, SHA-256, mtime), compara e monta um plano determinístico.
Uma pasta de nuvem só entra se já estiver montada localmente por
você; credenciais nunca são pedidas nem gravadas, e nenhuma conexão
viva é fingida.

Uso:
  ./bin/ara601 demo                  demonstração offline (manifestos de exemplo)
  ./bin/ara601 demo --json           a mesma demo em JSON
  ./bin/ara601 manifesto <pasta>     manifesto JSON da pasta (stdout)
  ./bin/ara601 manifesto <pasta> --saida base.json --rotulo "notebook"
  ./bin/ara601 comparar <a> <b>      plano entre pastas ou manifestos .json
  ./bin/ara601 comparar <a> <b> --base base.json --estrategia manual
  ./bin/ara601 sincronizar <origem> <destino>            dry-run (padrão)
  ./bin/ara601 sincronizar <origem> <destino> --aplicar  copia de verdade
  ./bin/ara601 grafico               imprime assets/grafico.svg
  ./bin/ara601 grafico arq.svg       grava o gráfico em arq.svg
  ./bin/ara601 serve                 armários web em http://127.0.0.1:${PORTA_PADRAO}/
  ./bin/ara601 --version             versão
  ./bin/ara601 help                  esta ajuda

Estratégias:
  espelho    a origem (A) vence: copia/atualiza em B e apaga o que só há em B
  mais-novo  divergência vai para o mtime mais recente (empate = conflito)
  manual     conflitos são só listados, nunca resolvidos sozinhos

Com --base (manifesto da última sincronização), a comparação é de
três vias: quem mudou desde a base vence; se os dois mudaram, é
conflito. Conflitos nunca são tocados, nem com --aplicar.
`;

function opcao(args: string[], nome: string): string | undefined {
  const i = args.indexOf(nome);
  return i >= 0 ? args[i + 1] : undefined;
}

function posicionais(args: string[]): string[] {
  const comValor = new Set(["--saida", "--rotulo", "--base", "--estrategia", "--porta"]);
  const r: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (comValor.has(args[i])) i++;
    else if (!args[i].startsWith("--")) r.push(args[i]);
  }
  return r;
}

function imprimirPlano(plano: Plano, rotuloA: string, rotuloB: string): void {
  const e = plano.estatisticas;
  console.log(`A: ${mascararSegredos(rotuloA)} — ${e.arquivosA} arquivos, ${e.bytesA} bytes (${formatarBytes(e.bytesA)})`);
  console.log(`B: ${mascararSegredos(rotuloB)} — ${e.arquivosB} arquivos, ${e.bytesB} bytes (${formatarBytes(e.bytesB)})`);
  console.log(`Estratégia: ${plano.estrategia}${plano.comBase ? " (com base de três vias)" : " (sem base)"}`);
  for (const acao of plano.acoes) {
    console.log(`  ${acao.caminho.padEnd(28)} ${ROTULO_ACAO[acao.tipo].padEnd(22)} ${acao.motivo}`);
  }
  console.log(
    `Caminhos: ${e.caminhos} · iguais ${e.iguais} · diferentes ${e.diferentes} · ` +
      `só em A ${e.soEmA} · só em B ${e.soEmB}`,
  );
  console.log(
    `Ações executáveis: ${e.acoes} · conflitos: ${e.conflitos} · ` +
      `bytes a copiar: ${e.bytesACopiar} (${formatarBytes(e.bytesACopiar)})`,
  );
}

export function executar(argv: string[]): number {
  const [comando, ...args] = argv;
  try {
    switch (comando) {
      case undefined:
      case "help":
      case "--help":
      case "-h":
        console.log(AJUDA);
        return 0;
      case "--version":
      case "-v":
      case "version":
        console.log(`ara601 ${VERSAO}`);
        return 0;
      case "demo": {
        const demo = executarDemo();
        if (args.includes("--json")) {
          console.log(JSON.stringify({ ok: true, ...demo }, null, 2));
        } else {
          process.stdout.write(relatorioDemo(demo));
        }
        return 0;
      }
      case "grafico": {
        const svg = gerarGrafico();
        const destino = posicionais(args)[0];
        if (destino) writeFileSync(destino, svg);
        else process.stdout.write(svg);
        return 0;
      }
      case "serve": {
        const portaBruta = opcao(args, "--porta");
        const porta = portaBruta === undefined ? PORTA_PADRAO : Number(portaBruta);
        if (!Number.isInteger(porta) || porta < 1 || porta > 65535) {
          throw new ErroSync(`porta inválida: ${portaBruta}`);
        }
        servir(porta);
        return 0;
      }
      case "manifesto": {
        const [pasta] = posicionais(args);
        if (!pasta) throw new ErroSync("uso: manifesto <pasta> [--saida arq.json]");
        const manifesto = varrerPasta(pasta, opcao(args, "--rotulo"));
        const texto = JSON.stringify(manifesto, null, 2) + "\n";
        const saida = opcao(args, "--saida");
        if (saida) {
          writeFileSync(saida, texto);
          console.log(
            `manifesto gravado em ${mascararSegredos(saida)}: ${manifesto.arquivos.length} arquivos`,
          );
        } else {
          process.stdout.write(texto);
        }
        return 0;
      }
      case "comparar": {
        const [ladoA, ladoB] = posicionais(args);
        if (!ladoA || !ladoB) throw new ErroSync("uso: comparar <a> <b> [--base arq] [--estrategia e]");
        const a = carregarLado(ladoA);
        const b = carregarLado(ladoB);
        const baseArq = opcao(args, "--base");
        const base = baseArq ? lerManifestoArquivo(baseArq) : undefined;
        const estrategia = validarEstrategia(opcao(args, "--estrategia") ?? "manual");
        const plano = comparar(a, b, estrategia, base);
        if (args.includes("--json")) console.log(JSON.stringify({ ok: true, plano }, null, 2));
        else imprimirPlano(plano, a.rotulo, b.rotulo);
        return plano.estatisticas.conflitos > 0 ? 2 : 0;
      }
      case "sincronizar": {
        const [origem, destino] = posicionais(args);
        if (!origem || !destino) {
          throw new ErroSync("uso: sincronizar <origem> <destino> [--aplicar] [--estrategia e]");
        }
        const a = varrerPasta(origem);
        const b = varrerPasta(destino);
        const baseArq = opcao(args, "--base");
        const base = baseArq ? lerManifestoArquivo(baseArq) : undefined;
        const estrategia = validarEstrategia(opcao(args, "--estrategia") ?? "espelho");
        const plano = comparar(a, b, estrategia, base);
        imprimirPlano(plano, a.rotulo, b.rotulo);
        if (!args.includes("--aplicar")) {
          console.log("Dry-run: nada foi copiado. Repita com --aplicar para executar o plano.");
          return plano.estatisticas.conflitos > 0 ? 2 : 0;
        }
        const r = aplicarPlano(origem, destino, plano, a, b);
        console.log(
          `Aplicado entre pastas locais: ${r.copiados} copiados, ${r.atualizados} atualizados, ` +
            `${r.excluidos} excluídos, ${r.conflitosIgnorados} conflitos não tocados, ` +
            `${r.bytesCopiados} bytes copiados (SHA-256 conferido).`,
        );
        return r.conflitosIgnorados > 0 ? 2 : 0;
      }
      default:
        console.error(`comando desconhecido: ${mascararSegredos(comando)}\n`);
        console.log(AJUDA);
        return 1;
    }
  } catch (erro) {
    if (erro instanceof ErroSync) {
      console.error(`erro: ${mascararSegredos(erro.message)}`);
      return 1;
    }
    throw erro;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = executar(process.argv.slice(2));
}
