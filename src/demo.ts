// demo.ts — demonstração determinística e offline do ARA 601.
// Lê os três manifestos de exemplo locais (exemplo/) e compara com
// base de três vias. Nenhuma pasta real é tocada, nenhuma rede.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  comparar,
  formatarBytes,
  validarManifesto,
  ROTULO_ACAO,
} from "./sincronizador.ts";
import type { Manifesto, Plano } from "./sincronizador.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");

export interface Demo {
  a: Manifesto;
  b: Manifesto;
  base: Manifesto;
  plano: Plano;
  porEstrategia: Record<string, { acoes: number; conflitos: number; bytesACopiar: number }>;
}

function lerExemplo(nome: string): Manifesto {
  return validarManifesto(JSON.parse(readFileSync(join(RAIZ, "exemplo", nome), "utf8")));
}

export function executarDemo(): Demo {
  const base = lerExemplo("manifesto-base.json");
  const a = lerExemplo("manifesto-a.json");
  const b = lerExemplo("manifesto-b.json");
  const plano = comparar(a, b, "manual", base);
  const porEstrategia: Demo["porEstrategia"] = {};
  for (const est of ["espelho", "mais-novo", "manual"] as const) {
    const p = comparar(a, b, est, base);
    porEstrategia[est] = {
      acoes: p.estatisticas.acoes,
      conflitos: p.estatisticas.conflitos,
      bytesACopiar: p.estatisticas.bytesACopiar,
    };
  }
  return { a, b, base, plano, porEstrategia };
}

export function relatorioDemo(demo: Demo): string {
  const { a, b, base, plano } = demo;
  const e = plano.estatisticas;
  const linhas: string[] = [
    "ARA 601 · Sincronizador de Arquivos — demonstração (offline, manifestos de exemplo)",
    "Dois armários, fichas espelhadas: nada sai desta máquina.",
    "",
    `Base: ${base.rotulo} (${base.arquivos.length} arquivos)`,
    `A: ${a.rotulo} — ${e.arquivosA} arquivos, ${e.bytesA} bytes (${formatarBytes(e.bytesA)})`,
    `B: ${b.rotulo} — ${e.arquivosB} arquivos, ${e.bytesB} bytes (${formatarBytes(e.bytesB)})`,
    "",
    "Plano (estratégia manual, com base de três vias):",
  ];
  for (const acao of plano.acoes) {
    linhas.push(`  ${acao.caminho.padEnd(24)} ${ROTULO_ACAO[acao.tipo].padEnd(22)} ${acao.motivo}`);
  }
  linhas.push(
    "",
    `Caminhos: ${e.caminhos} · iguais ${e.iguais} · diferentes ${e.diferentes} · ` +
      `só em A ${e.soEmA} · só em B ${e.soEmB}`,
    `Ações executáveis: ${e.acoes} · conflitos (só listados): ${e.conflitos} · ` +
      `bytes a copiar: ${e.bytesACopiar} (${formatarBytes(e.bytesACopiar)})`,
    "",
    "Mesmos manifestos, outras estratégias (com a mesma base):",
  );
  for (const [nome, r] of Object.entries(demo.porEstrategia)) {
    linhas.push(
      `  ${nome.padEnd(10)} ${r.acoes} ações, ${r.conflitos} conflitos, ${r.bytesACopiar} bytes a copiar`,
    );
  }
  linhas.push(
    "",
    "Pastas de nuvem só entram se já estiverem montadas localmente por você;",
    "o 601 nunca pede nem grava credenciais e não finge conexão viva.",
  );
  return linhas.join("\n") + "\n";
}
