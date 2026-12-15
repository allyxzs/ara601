// servidor.test.ts — API JSON em 127.0.0.1, porta efêmera.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { criarServidor, PORTA_PADRAO } from "../src/servidor.ts";
import { executarDemo } from "../src/demo.ts";

let servidor: Server;
let base: string;

async function chamar(caminho: string, metodo = "GET", corpo?: unknown) {
  const r = await fetch(`${base}${caminho}`, {
    method: metodo,
    headers: { "content-type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  return { status: r.status, dados: (await r.json().catch(() => ({}))) as Record<string, any> };
}

before(async () => {
  servidor = criarServidor();
  await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

after(async () => {
  await new Promise<void>((resolve) => servidor.close(() => resolve()));
});

test("porta padrão é 6010", () => {
  assert.equal(PORTA_PADRAO, 6010);
});

test("GET / serve os dois armários sem CDN", async () => {
  const r = await fetch(`${base}/`);
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /dois armários de arquivo frente a frente/);
  assert.match(html, /ARMÁRIO A/);
  assert.match(html, /ARMÁRIO B/);
  assert.doesNotMatch(html, /https?:\/\/(?!127\.0\.0\.1)/);
});

test("health e demo", async () => {
  const health = await chamar("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.dados.ok, true);
  assert.equal(health.dados.servico, "ara601");
  const demo = await chamar("/api/demo");
  assert.equal(demo.status, 200);
  assert.equal(demo.dados.plano.estatisticas.caminhos, 10);
  assert.equal(demo.dados.plano.estatisticas.conflitos, 2);
});

test("POST /api/comparar recalcula por estratégia", async () => {
  const demo = executarDemo();
  const espelho = await chamar("/api/comparar", "POST", {
    a: demo.a, b: demo.b, base: demo.base, estrategia: "espelho",
  });
  assert.equal(espelho.status, 200);
  assert.equal(espelho.dados.plano.estatisticas.acoes, 8);
  assert.equal(espelho.dados.plano.estatisticas.conflitos, 0);
  const manual = await chamar("/api/comparar", "POST", { a: demo.a, b: demo.b });
  assert.equal(manual.status, 200);
  assert.equal(manual.dados.plano.comBase, false);
});

test("erros: manifesto inválido 400, rota 404, método 405", async () => {
  const ruim = await chamar("/api/comparar", "POST", { a: {}, b: {} });
  assert.equal(ruim.status, 400);
  assert.equal(ruim.dados.ok, false);
  const estrategiaRuim = await chamar("/api/comparar", "POST", {
    a: { arquivos: [] }, b: { arquivos: [] }, estrategia: "magica",
  });
  assert.equal(estrategiaRuim.status, 400);
  assert.equal((await chamar("/api/nada")).status, 404);
  assert.equal((await chamar("/api/comparar", "GET")).status, 405);
  assert.equal((await chamar("/api/health", "POST", {})).status, 405);
});
