// grafico.ts — SVG determinístico gerado pelo próprio código a
// partir da demo: fichas por desfecho do plano e bytes por armário.

import { executarDemo } from "./demo.ts";
import type { TipoAcao } from "./sincronizador.ts";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const CORES: Record<string, string> = {
  igual: "#7d8b74",
  "copiar-a-para-b": "#2e6f8e",
  "copiar-b-para-a": "#b07d2b",
  atualizar: "#4a7c59",
  excluir: "#9c4a3c",
  conflito: "#a31621",
};

export function gerarGrafico(): string {
  const demo = executarDemo();
  const cont = (tipos: TipoAcao[]) =>
    demo.plano.acoes.filter((a) => tipos.includes(a.tipo)).length;
  const barras: Array<[string, number, string]> = [
    ["iguais", cont(["igual"]), CORES.igual],
    ["copiar A → B", cont(["copiar-a-para-b"]), CORES["copiar-a-para-b"]],
    ["copiar B → A", cont(["copiar-b-para-a"]), CORES["copiar-b-para-a"]],
    ["atualizar", cont(["atualizar-a", "atualizar-b"]), CORES.atualizar],
    ["excluir", cont(["excluir-a", "excluir-b"]), CORES.excluir],
    ["conflitos", cont(["conflito"]), CORES.conflito],
  ];
  const e = demo.plano.estatisticas;
  const max = Math.max(...barras.map((b) => b[1]), 1);
  const L = 760;
  const alturaBarra = 34;
  const topo = 92;
  const H = topo + barras.length * alturaBarra + 86;
  const x0 = 190;
  const larguraMax = 430;
  const partes: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}" viewBox="0 0 ${L} ${H}" role="img">`,
    `<rect width="${L}" height="${H}" fill="#f4efe4"/>`,
    `<text x="32" y="40" font-family="Georgia, serif" font-size="24" fill="#2b2b26">ARA 601 · plano da demonstração</text>`,
    `<text x="32" y="64" font-family="monospace" font-size="13" fill="#5a5648">${e.caminhos} caminhos · ${e.acoes} ações · ${e.conflitos} conflitos · ${e.bytesACopiar} bytes a copiar</text>`,
  ];
  barras.forEach(([rotulo, valor, cor], i) => {
    const y = topo + i * alturaBarra;
    const w = Math.round((valor / max) * larguraMax);
    partes.push(
      `<text x="${x0 - 12}" y="${y + 17}" text-anchor="end" font-family="monospace" font-size="13" fill="#2b2b26">${esc(rotulo)}</text>`,
      `<rect x="${x0}" y="${y}" width="${Math.max(w, 2)}" height="22" rx="3" fill="${cor}"/>`,
      `<text x="${x0 + Math.max(w, 2) + 10}" y="${y + 17}" font-family="monospace" font-size="13" fill="#2b2b26">${valor}</text>`,
    );
  });
  const yRodape = topo + barras.length * alturaBarra + 34;
  partes.push(
    `<text x="32" y="${yRodape}" font-family="monospace" font-size="13" fill="#5a5648">armário A: ${e.arquivosA} arquivos, ${e.bytesA} bytes · armário B: ${e.arquivosB} arquivos, ${e.bytesB} bytes</text>`,
    `<text x="32" y="${yRodape + 22}" font-family="monospace" font-size="13" fill="#5a5648">estratégia manual com base de três vias · manifestos de exemplo locais · offline</text>`,
    "</svg>",
  );
  return partes.join("\n") + "\n";
}
