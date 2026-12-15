# ARA 601 · Sincronizador de Arquivos

![Demonstração do ARA 601: a ficha novo-a.txt atravessando do armário A para o B](assets/demo.gif)

<img src="assets/logo.svg" width="96" alt="Logo do ARA 601: dois armários de arquivo frente a frente">

> **Dois armários, fichas espelhadas: nada sai desta máquina.**

Pastas espelhadas entre dispositivos e nuvens — do jeito local e
privado. O 601 varre pastas **locais**, gera um manifesto de cada lado
(caminho relativo, tamanho, SHA-256, data de modificação), compara os
dois e monta um **plano de sincronização determinístico**: o que
copiar para lá, o que copiar para cá, o que atualizar, o que excluir
e onde há **conflito** de verdade. Você revisa o plano e só então,
se quiser, aplica — entre pastas locais que você indicou.

Sem nuvem fingida: uma pasta de nuvem só entra no jogo se **já
estiver montada localmente por você** (pelo cliente oficial do
serviço, por exemplo). O 601 nunca pede, nunca grava e nunca
transmite credenciais; qualquer segredo que apareça num texto de
saída é mascarado (`token=••••1234`). É uma ferramenta local
determinística, em TypeScript no Node 22+, só com a biblioteca
padrão e **zero dependências** — sem IA, sem conta, sem rede.

## O que ele faz

- **Varredura real e recursiva** de uma pasta local, gerando o
  manifesto JSON (links simbólicos são ignorados, nunca seguidos).
- **Comparação de dois lados** — pasta × pasta, manifesto × manifesto
  ou mistura — com **base opcional de três vias** (o manifesto da
  última sincronização), que é quem diz quem mudou de verdade.
- **Plano determinístico**, caminho a caminho, sempre na mesma ordem:
  `igual`, `copiar A → B`, `copiar B → A`, `atualizar` (quem venceu),
  `excluir` e `CONFLITO` (os dois lados mudaram, ou um apagou e o
  outro modificou).
- **Três estratégias**:
  - `espelho` — a origem (A) vence sempre: copia/atualiza em B e
    apaga em B o que só existe lá;
  - `mais-novo` — na divergência sem base, o `mtime` mais recente
    vence (empate de horário com conteúdo diferente é conflito);
  - `manual` — conflitos são **só listados**, nunca resolvidos
    sozinhos. Com base, `manual` e `mais-novo` convergem: quem mudou
    desde a base vence, e mudança dos dois lados é conflito.
- **Aplicação real só entre pastas locais**, com **dry-run por
  padrão**: `sincronizar` mostra o plano e não toca em nada; com
  `--aplicar`, copia preservando o `mtime`, confere o SHA-256 de cada
  cópia e **nunca toca num conflito**. Pastas iguais ou uma dentro da
  outra são recusadas.
- **Estatísticas do plano**: arquivos e bytes de cada lado, iguais,
  diferentes, só-num-lado, ações executáveis, conflitos e bytes a
  copiar.

## A demonstração (offline, valores reais)

A demo lê os três manifestos de exemplo locais em
[`exemplo/`](exemplo/) — base da última sincronização, armário A
(notebook) e armário B (pasta local montada) — e compara com base de
três vias, na estratégia manual. Nenhuma pasta real é tocada:

```console
$ ./bin/ara601 demo
ARA 601 · Sincronizador de Arquivos — demonstração (offline, manifestos de exemplo)
Dois armários, fichas espelhadas: nada sai desta máquina.

Base: base (última sincronização) (7 arquivos)
A: armário A — notebook — 8 arquivos, 249260 bytes (243 KiB)
B: armário B — pasta local montada — 7 arquivos, 244095 bytes (238 KiB)

Plano (estratégia manual, com base de três vias):
  antigo/manual.pdf        CONFLITO               apagado num lado e modificado no outro
  compartilhado.txt        igual                  mesmo SHA-256 nos dois lados
  docs/checklist.txt       copiar A → B           novo em A desde a base
  docs/orcamento.csv       atualizar A (B vence)  só B mudou desde a base
  docs/relatorio.md        atualizar B (A vence)  só A mudou desde a base
  fotos/praia.jpg          igual                  mesmo SHA-256 nos dois lados
  notas/ideias.txt         CONFLITO               os dois lados mudaram desde a base, para conteúdos diferentes
  novo-a.txt               copiar A → B           novo em A desde a base
  novo-b.txt               copiar B → A           novo em B desde a base
  projetos/plano.txt       excluir de B           apagado em A desde a base; B não mudou

Caminhos: 10 · iguais 2 · diferentes 3 · só em A 3 · só em B 2
Ações executáveis: 6 · conflitos (só listados): 2 · bytes a copiar: 3450 (3,4 KiB)

Mesmos manifestos, outras estratégias (com a mesma base):
  espelho    8 ações, 0 conflitos, 8960 bytes a copiar
  mais-novo  6 ações, 2 conflitos, 3450 bytes a copiar
  manual     6 ações, 2 conflitos, 3450 bytes a copiar
```

Repare nos dois conflitos: `notas/ideias.txt` mudou dos dois lados
desde a base, e `antigo/manual.pdf` foi apagado em B mas modificado
em A. Nenhuma estratégia honesta resolve isso sozinha — o 601 lista e
espera você decidir. Já no `espelho`, A vence tudo: 8 ações, 0
conflitos, 8.960 bytes a copiar (e o que só existe em B seria
apagado).

![Os dois armários do ARA 601 com as fichas espelhadas e os selos do plano](assets/print.png)

![Gráfico do plano da demonstração, gerado pelo próprio código](assets/grafico.svg)

O gráfico acima é gerado pelo próprio agente (`./bin/ara601 grafico`),
de forma determinística, byte a byte: 10 caminhos, 6 ações, 2
conflitos, 3.450 bytes a copiar.

## Como rodar (CLI)

Requer Node 22+ (o TypeScript roda direto, com type stripping nativo;
não há build nem `npm install`).

```console
./bin/ara601 demo                 # demonstração offline
./bin/ara601 demo --json          # a mesma demo em JSON
./bin/ara601 --version            # ara601 1.0.0
./bin/ara601 --help               # ajuda completa
```

O fluxo de verdade, entre duas pastas locais suas:

```console
# 1. guarde a base depois de uma sincronização boa
./bin/ara601 manifesto ~/documentos --saida base.json --rotulo "notebook"

# 2. compare (pasta × pasta, manifesto × manifesto, ou mistura)
./bin/ara601 comparar ~/documentos /mnt/nuvem-montada/documentos --base base.json

# 3. sincronize: dry-run por padrão, nada é tocado
./bin/ara601 sincronizar ~/documentos /mnt/nuvem-montada/documentos --base base.json

# 4. convencido do plano? aplique (conflitos continuam intocados)
./bin/ara601 sincronizar ~/documentos /mnt/nuvem-montada/documentos --base base.json --aplicar

# espelho puro (origem vence, apaga o excedente no destino):
./bin/ara601 sincronizar ~/documentos ~/backup-documentos --estrategia espelho --aplicar
```

Códigos de saída: `0` plano limpo, `2` há conflitos listados (nada
deles foi tocado), `1` erro de uso ou de leitura.

## Interface web: os dois armários

```console
./bin/ara601 serve                # http://127.0.0.1:6010/
```

A página é uma sala de arquivo: dois armários de aço frente a frente
— o A verde-acinzentado, o B azul — com gavetas de puxador e
porta-etiqueta de latão. Cada caminho vira uma **ficha** em cada
armário (ou o espaço tracejado de “sem ficha”), alinhadas linha a
linha, e no corredor central cada ficha ganha o **selo do seu
destino**: copiar →, ← copiar, atualizar, igual, excluir ou
⚠ conflito. Clicar numa ficha mostra o motivo da decisão; trocar a
estratégia e recalcular chama a API local e redesenha os selos. A
interface mostra os dados reais da demonstração — aplicar de verdade
continua sendo só pela CLI, entre pastas locais, com `--aplicar`.
O servidor escuta **somente em `127.0.0.1:6010`**.

## API JSON

| Rota | Método | O que devolve |
| --- | --- | --- |
| `/` | GET | a página dos dois armários |
| `/api/health` | GET | `{ ok, servico: "ara601", nome, versao, porta }` |
| `/api/demo` | GET | manifestos de exemplo + plano + resumo por estratégia |
| `/api/comparar` | POST | plano para `{ a, b, base?, estrategia? }` (manifestos JSON) |

Erros vêm como `{ ok: false, erro }` com 400 (manifesto/estratégia
inválidos), 404 (rota) ou 405 (método). A API só compara manifestos
enviados no corpo — nenhuma rota lê ou escreve pastas reais.

```console
curl -s http://127.0.0.1:6010/api/health
curl -s http://127.0.0.1:6010/api/demo | head -c 200
```

## Estrutura

```
bin/ara601              lançador executável (sh → node src/main.ts)
src/sincronizador.ts    núcleo: varredura, manifestos, plano, aplicação
src/demo.ts             demonstração determinística offline
src/grafico.ts          assets/grafico.svg gerado pelo próprio código
src/pagina.ts           UI-objeto: os dois armários frente a frente
src/servidor.ts         HTTP local 127.0.0.1:6010 + API JSON
src/main.ts             CLI
exemplo/                manifestos-base/a/b.json da demonstração
tests/                  núcleo, demo/gráfico, CLI e servidor
tools/gerar_assets.py   gera print.png e demo.gif (PIL)
assets/                 logo.svg, print.png, demo.gif, grafico.svg
```

## Testes

```console
make test        # node --test tests/*.test.ts
make check       # testes + grafico byte a byte + demo
make demo        # a demonstração
make grafico     # regenera assets/grafico.svg
make assets      # regenera print.png e demo.gif (requer PIL)
make serve       # sobe os armários em 127.0.0.1:6010
```

São 23 testes: varredura com SHA-256 conferido, validação de
manifesto (caminho inseguro/duplicado/hash ruim), plano de três vias
com todos os desfechos, as três estratégias, aplicação real em pastas
temporárias (copiar/atualizar/excluir sem tocar conflito), recusa de
pastas aninhadas, máscara de segredos, valores fixos da demo, CLI de
ponta a ponta (dry-run e `--aplicar`) e a API JSON completa.

## Privacidade

Tudo roda na sua máquina: sem rede externa, sem CDN, sem fonte
externa, sem dependências. O servidor escuta só em `127.0.0.1`. A
demo e os testes são 100% offline e determinísticos, com dados de
exemplo locais. Integração com nuvem não é fingida: o 601 só enxerga
pastas locais — se uma delas for uma pasta de nuvem montada por você,
ótimo; as credenciais continuam sendo só suas, no cliente oficial do
serviço, e nunca passam por aqui.

## Licença

MIT — Copyright (c) 2026 allyxzs. Veja [LICENSE](LICENSE).

---

Família ARA · agente 601, da leva 6xx (Automação & Integrações).
