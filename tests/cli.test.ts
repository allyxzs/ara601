// cli.test.ts — bin/ara601 de verdade: demo, manifesto, comparar,
// sincronizar dry-run e --aplicar em pastas temporárias.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const BIN = join(RAIZ, "bin", "ara601");

function rodar(...args: string[]) {
  return spawnSync(BIN, args, { encoding: "utf8" });
}

test("--version e --help", () => {
  assert.match(execFileSync(BIN, ["--version"], { encoding: "utf8" }), /ara601 1\.0\.0/);
  const ajuda = execFileSync(BIN, ["--help"], { encoding: "utf8" });
  assert.match(ajuda, /sincronizar <origem> <destino>/);
  assert.match(ajuda, /127\.0\.0\.1:6010/);
  assert.equal(rodar("comando-que-nao-existe").status, 1);
});

test("demo e demo --json com valores fixos", () => {
  const demo = execFileSync(BIN, ["demo"], { encoding: "utf8" });
  assert.match(demo, /Caminhos: 10 · iguais 2/);
  assert.match(demo, /bytes a copiar: 3450/);
  const json = JSON.parse(execFileSync(BIN, ["demo", "--json"], { encoding: "utf8" }));
  assert.equal(json.plano.estatisticas.conflitos, 2);
});

test("grafico imprime SVG determinístico", () => {
  const g1 = execFileSync(BIN, ["grafico"], { encoding: "utf8" });
  const g2 = execFileSync(BIN, ["grafico"], { encoding: "utf8" });
  assert.equal(g1, g2);
  assert.match(g1, /^<svg /);
});

test("manifesto, comparar e sincronizar dry-run/--aplicar", () => {
  const a = mkdtempSync(join(tmpdir(), "ara601-cli-a-"));
  const b = mkdtempSync(join(tmpdir(), "ara601-cli-b-"));
  try {
    writeFileSync(join(a, "relatorio.md"), "# relatório\n");
    writeFileSync(join(b, "velho.txt"), "só em B\n");
    const manifesto = JSON.parse(execFileSync(BIN, ["manifesto", a], { encoding: "utf8" }));
    assert.equal(manifesto.arquivos.length, 1);
    assert.equal(manifesto.arquivos[0].caminho, "relatorio.md");
    assert.match(manifesto.arquivos[0].sha256, /^[0-9a-f]{64}$/);

    const comparar = rodar("comparar", a, b, "--estrategia", "espelho");
    assert.equal(comparar.status, 0);
    assert.match(comparar.stdout, /copiar A → B/);
    assert.match(comparar.stdout, /excluir de B/);

    const dry = rodar("sincronizar", a, b);
    assert.equal(dry.status, 0);
    assert.match(dry.stdout, /Dry-run: nada foi copiado/);
    assert.equal(existsSync(join(b, "relatorio.md")), false);
    assert.equal(existsSync(join(b, "velho.txt")), true);

    const aplicado = rodar("sincronizar", a, b, "--aplicar");
    assert.equal(aplicado.status, 0);
    assert.match(aplicado.stdout, /1 copiados/);
    assert.equal(readFileSync(join(b, "relatorio.md"), "utf8"), "# relatório\n");
    assert.equal(existsSync(join(b, "velho.txt")), false);
  } finally {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  }
});

test("comparar manifestos de exemplo com base sai 2 por conflito", () => {
  const r = rodar(
    "comparar",
    join(RAIZ, "exemplo", "manifesto-a.json"),
    join(RAIZ, "exemplo", "manifesto-b.json"),
    "--base", join(RAIZ, "exemplo", "manifesto-base.json"),
  );
  assert.equal(r.status, 2);
  assert.match(r.stdout, /CONFLITO/);
  assert.match(r.stdout, /conflitos: 2/);
});
