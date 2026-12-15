// sincronizador.test.ts — núcleo: varredura real, comparação de
// três vias, estratégias, aplicação em pastas temporárias, máscara.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  aplicarPlano,
  comparar,
  formatarBytes,
  mascararSegredos,
  validarManifesto,
  varrerPasta,
  ErroSync,
} from "../src/sincronizador.ts";
import type { Entrada, Manifesto } from "../src/sincronizador.ts";

const T0 = "2026-12-10T10:00:00.000Z";
const TA = "2026-12-14T09:30:00.000Z";
const TB = "2026-12-14T15:45:00.000Z";
const e = (caminho: string, tamanho: number, par: string, mtime = T0): Entrada => ({
  caminho,
  tamanho,
  sha256: par.repeat(32),
  mtime,
});
const m = (rotulo: string, arquivos: Entrada[]): Manifesto => ({ versao: 1, rotulo, arquivos });

function pastaTemp(): string {
  return mkdtempSync(join(tmpdir(), "ara601-"));
}

test("varredura recursiva gera manifesto com SHA-256 real e ordem estável", () => {
  const raiz = pastaTemp();
  try {
    mkdirSync(join(raiz, "docs"));
    writeFileSync(join(raiz, "docs", "a.txt"), "abc");
    writeFileSync(join(raiz, "b.txt"), "");
    const manifesto = varrerPasta(raiz, "teste");
    assert.equal(manifesto.arquivos.length, 2);
    assert.deepEqual(
      manifesto.arquivos.map((x) => x.caminho),
      ["b.txt", "docs/a.txt"],
    );
    const a = manifesto.arquivos[1];
    assert.equal(a.tamanho, 3);
    // SHA-256 conhecido de "abc".
    assert.equal(a.sha256, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    assert.ok(!Number.isNaN(Date.parse(a.mtime)));
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test("varredura de pasta inexistente é erro claro", () => {
  assert.throws(() => varrerPasta(join(tmpdir(), "ara601-nao-existe-xyz")), ErroSync);
});

test("validarManifesto rejeita caminho inseguro, duplicado e sha ruim", () => {
  assert.throws(() => validarManifesto({ arquivos: [e("../fora.txt", 1, "aa")] }), /inseguro/);
  assert.throws(
    () => validarManifesto({ arquivos: [e("a.txt", 1, "aa"), e("a.txt", 2, "bb")] }),
    /duplicado/,
  );
  assert.throws(
    () => validarManifesto({ arquivos: [{ caminho: "a.txt", tamanho: 1, sha256: "xyz", mtime: T0 }] }),
    /sha256/,
  );
  assert.throws(() => validarManifesto({}), /arquivos/);
});

test("três vias: copiar, atualizar, excluir, igual e os dois conflitos", () => {
  const base = m("base", [e("igual.txt", 10, "11"), e("mudou-a.txt", 10, "22"), e("apagado.txt", 10, "33"), e("ambos.txt", 10, "44")]);
  const a = m("A", [e("igual.txt", 10, "11"), e("mudou-a.txt", 12, "2a", TA), e("ambos.txt", 11, "4a", TA), e("novo-a.txt", 5, "aa", TA)]);
  const b = m("B", [e("igual.txt", 10, "11"), e("mudou-a.txt", 10, "22"), e("apagado.txt", 10, "33"), e("ambos.txt", 13, "4b", TB), e("novo-b.txt", 6, "bb", TB)]);
  const plano = comparar(a, b, "manual", base);
  const porCaminho = new Map(plano.acoes.map((x) => [x.caminho, x.tipo]));
  assert.equal(porCaminho.get("igual.txt"), "igual");
  assert.equal(porCaminho.get("mudou-a.txt"), "atualizar-b");
  assert.equal(porCaminho.get("apagado.txt"), "excluir-b");
  assert.equal(porCaminho.get("ambos.txt"), "conflito");
  assert.equal(porCaminho.get("novo-a.txt"), "copiar-a-para-b");
  assert.equal(porCaminho.get("novo-b.txt"), "copiar-b-para-a");
  assert.equal(plano.estatisticas.conflitos, 1);
  assert.equal(plano.estatisticas.bytesACopiar, 12 + 5 + 6);
});

test("apagado num lado e modificado no outro é conflito", () => {
  const base = m("base", [e("x.txt", 10, "11")]);
  const a = m("A", [e("x.txt", 12, "1a", TA)]);
  const b = m("B", []);
  assert.equal(comparar(a, b, "manual", base).acoes[0].tipo, "conflito");
});

test("espelho: A vence, apaga o que só há em B, sem conflito", () => {
  const a = m("A", [e("x.txt", 10, "aa", TA), e("so-a.txt", 1, "cc", TA)]);
  const b = m("B", [e("x.txt", 99, "bb", TB), e("so-b.txt", 1, "dd", TB)]);
  const plano = comparar(a, b, "espelho");
  const porCaminho = new Map(plano.acoes.map((x) => [x.caminho, x.tipo]));
  assert.equal(porCaminho.get("x.txt"), "atualizar-b");
  assert.equal(porCaminho.get("so-a.txt"), "copiar-a-para-b");
  assert.equal(porCaminho.get("so-b.txt"), "excluir-b");
  assert.equal(plano.estatisticas.conflitos, 0);
});

test("sem base: manual lista divergência como conflito; mais-novo usa mtime", () => {
  const a = m("A", [e("x.txt", 10, "aa", TA)]);
  const b = m("B", [e("x.txt", 10, "bb", TB)]);
  assert.equal(comparar(a, b, "manual").acoes[0].tipo, "conflito");
  assert.equal(comparar(a, b, "mais-novo").acoes[0].tipo, "atualizar-a");
  const bEmpate = m("B", [e("x.txt", 10, "bb", TA)]);
  assert.equal(comparar(a, bEmpate, "mais-novo").acoes[0].tipo, "conflito");
});

test("aplicar copia/atualiza/exclui de verdade e não toca conflito", () => {
  const raizA = pastaTemp();
  const raizB = pastaTemp();
  try {
    writeFileSync(join(raizA, "novo.txt"), "conteúdo novo");
    writeFileSync(join(raizA, "mudou.txt"), "versão A");
    writeFileSync(join(raizB, "mudou.txt"), "versão velha B");
    writeFileSync(join(raizB, "so-b.txt"), "apagar no espelho");
    writeFileSync(join(raizA, "conflito.txt"), "lado A");
    writeFileSync(join(raizB, "conflito.txt"), "lado B");
    const base = m("base", []);
    // Sem base + manual: novo copia, mudou/conflito divergem -> conflito.
    let ma = varrerPasta(raizA);
    let mb = varrerPasta(raizB);
    let plano = comparar(ma, mb, "manual");
    let r = aplicarPlano(raizA, raizB, plano, ma, mb);
    assert.equal(readFileSync(join(raizB, "novo.txt"), "utf8"), "conteúdo novo");
    assert.equal(readFileSync(join(raizB, "mudou.txt"), "utf8"), "versão velha B");
    assert.equal(r.conflitosIgnorados, 2);
    assert.equal(base.arquivos.length, 0);
    // Manual copiou so-b também para A; apaga lá para o espelho excluir em B.
    rmSync(join(raizA, "so-b.txt"));
    // Espelho: A vence tudo, so-b some, conflito.txt vira o de A.
    ma = varrerPasta(raizA);
    mb = varrerPasta(raizB);
    plano = comparar(ma, mb, "espelho");
    r = aplicarPlano(raizA, raizB, plano, ma, mb);
    assert.equal(readFileSync(join(raizB, "mudou.txt"), "utf8"), "versão A");
    assert.equal(readFileSync(join(raizB, "conflito.txt"), "utf8"), "lado A");
    assert.equal(existsSync(join(raizB, "so-b.txt")), false);
    assert.ok(r.excluidos >= 1 && r.atualizados >= 2);
    // Depois do espelho, os manifestos conferem iguais.
    const depois = comparar(varrerPasta(raizA), varrerPasta(raizB), "manual");
    assert.equal(depois.estatisticas.iguais, depois.estatisticas.caminhos);
  } finally {
    rmSync(raizA, { recursive: true, force: true });
    rmSync(raizB, { recursive: true, force: true });
  }
});

test("aplicar recusa mesma pasta e pasta dentro da outra", () => {
  const raiz = pastaTemp();
  try {
    mkdirSync(join(raiz, "dentro"));
    const vazio = m("vazio", []);
    const plano = comparar(vazio, vazio, "espelho");
    assert.throws(() => aplicarPlano(raiz, raiz, plano, vazio, vazio), /mesma pasta/);
    assert.throws(() => aplicarPlano(raiz, join(raiz, "dentro"), plano, vazio, vazio), /dentro da outra/);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test("segredos são mascarados e bytes formatados em pt-BR", () => {
  assert.equal(mascararSegredos("token=abcdef1234 fim"), "token=••••1234 fim");
  assert.equal(mascararSegredos("Bearer xyzw9876"), "Bearer ••••9876");
  assert.equal(mascararSegredos("senha: minhasecreta"), "senha: ••••reta");
  assert.equal(formatarBytes(3450), "3,4 KiB");
  assert.equal(formatarBytes(300), "300 B");
});
