# Changelog

## 1.0.0 — 2026-12-15

- Lançamento do ARA 601 Sincronizador de Arquivos: pastas espelhadas
  entre dispositivos e nuvens do jeito local e privado, em TypeScript
  (Node 22+, só stdlib, zero dependências).
- Varredura recursiva real de pastas locais gerando manifestos
  (caminho relativo, tamanho, SHA-256, mtime), comparação de dois
  manifestos/pastas com base opcional de três vias e plano
  determinístico: copiar A → B, copiar B → A, atualizar, excluir,
  igual e conflito quando os dois lados divergem.
- Estratégias `espelho` (origem vence), `mais-novo` (mtime vence) e
  `manual` (conflitos só listados). Aplicação real apenas entre
  pastas locais indicadas, dry-run por padrão e `--aplicar` para
  copiar de verdade, com SHA-256 conferido após cada cópia.
- Nenhuma conexão de nuvem fingida: pasta de nuvem só se já montada
  localmente pelo usuário; credenciais nunca pedidas nem gravadas;
  segredos em saída mascarados.
- Interface-objeto: dois armários de arquivo de aço frente a frente,
  gavetas com puxador e porta-etiqueta de latão, fichas espelhadas e
  corredor central com a seta de destino de cada ficha. Servidor só
  em `127.0.0.1:6010`, com API JSON (`/api/health`, `/api/demo`,
  `POST /api/comparar`).
- CLI com `demo` determinística offline (manifestos de exemplo
  locais), `manifesto`, `comparar`, `sincronizar`, `grafico`,
  `serve`, `--version` e `--help`.
