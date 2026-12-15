// demo.test.ts — valores fixos da demonstração offline e gráfico.
import { test } from "node:test";
import assert from "node:assert/strict";
import { executarDemo, relatorioDemo } from "../src/demo.ts";
import { gerarGrafico } from "../src/grafico.ts";

test("demo: manifestos de exemplo e plano de três vias conferem", () => {
  const demo = executarDemo();
  const e = demo.plano.estatisticas;
  assert.equal(demo.base.arquivos.length, 7);
  assert.equal(e.arquivosA, 8);
  assert.equal(e.arquivosB, 7);
  assert.equal(e.bytesA, 249260);
  assert.equal(e.bytesB, 244095);
  assert.equal(e.caminhos, 10);
  assert.equal(e.iguais, 2);
  assert.equal(e.diferentes, 3);
  assert.equal(e.soEmA, 3);
  assert.equal(e.soEmB, 2);
  assert.equal(e.acoes, 6);
  assert.equal(e.conflitos, 2);
  assert.equal(e.bytesACopiar, 3450);
  const porCaminho = new Map(demo.plano.acoes.map((x) => [x.caminho, x.tipo]));
  assert.equal(porCaminho.get("docs/relatorio.md"), "atualizar-b");
  assert.equal(porCaminho.get("docs/orcamento.csv"), "atualizar-a");
  assert.equal(porCaminho.get("projetos/plano.txt"), "excluir-b");
  assert.equal(porCaminho.get("notas/ideias.txt"), "conflito");
  assert.equal(porCaminho.get("antigo/manual.pdf"), "conflito");
  assert.equal(demo.porEstrategia.espelho.acoes, 8);
  assert.equal(demo.porEstrategia.espelho.conflitos, 0);
  assert.equal(demo.porEstrategia.espelho.bytesACopiar, 8960);
});

test("relatório da demo é determinístico e rotula o offline", () => {
  const r1 = relatorioDemo(executarDemo());
  const r2 = relatorioDemo(executarDemo());
  assert.equal(r1, r2);
  assert.match(r1, /offline/);
  assert.match(r1, /bytes a copiar: 3450/);
  assert.match(r1, /nunca pede nem grava credenciais/);
});

test("grafico.svg é determinístico e traz os números da demo", () => {
  const g1 = gerarGrafico();
  assert.equal(g1, gerarGrafico());
  assert.match(g1, /<svg /);
  assert.match(g1, /10 caminhos · 6 ações · 2 conflitos · 3450 bytes/);
  assert.doesNotMatch(g1, /https?:\/\/(?!www\.w3\.org)/);
});
