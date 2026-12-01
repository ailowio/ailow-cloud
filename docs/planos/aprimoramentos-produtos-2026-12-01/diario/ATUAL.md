# Diário ativo — Aprimoramentos produtos 01/12 (as 3 últimas entradas)

> Quem escreve: **o orquestrador**, a partir do relatório do subagente e do diff revisado. Entrada ≤ 2 KB; passou de 3 entradas, mover as antigas (sem editar) para `ARQUIVO-*.md`.

### Execução e fecho · 2026-12-01 — Opus 5.5 · orquestrador
Feito: 16 sessões (Sonnet) em 5 ondas + 4 correções; PRs #52, #53, #54, #55, #58, #60 mergeados; CHANGELOG 1.10.0 (junto com Vendas, sessão `apps-15`).
Decisões novas: D-P7 (filtros: teste troca só a mecânica), D-P8 (4ª ação), D-P9 (`valores_eixo.codigo`, adendo ADR 020, para revisão do Pedro).
Falhas e aprendizado: L-0002 violada 2× por subagentes (recorrência 9); `e2e.sh` com contêiner fixo impedia rodar em paralelo (corrigido: nome por porta); 2 E2E novos escritos sem rodar falharam no CI (asserção errada); paginação sticky saiu do lugar com a 4ª ação (corrigido no app); `busca-paginacao` intermitente (corrigido no teste, sem mudar asserção).
Pendências: medidas da Marcant e eixo Modelagem em produção (pela UI); revisar D-P9.

### Planejamento · 2026-12-01 — Opus 5.5 · orquestrador
Feito: áudio de 20 min transcrito (AssemblyAI, fora do repo); 16 sessões em 5 ondas; decisões D-P1..D-P6 do Pedro; fronteira com a sessão de Vendas (`apps-15`) combinada por mensagem (arquivos e portas).
Achados: "Chegou mercadoria/Ajustar" no detalhe não quebrava na API: o aviso "toque na variação" aparecia fora da tela com 128 variações (PR01). "Taça" é o eixo do tamanho do bojo do sutiã (A, B, C, D), na biblioteca e desligado das categorias (ADR 019). A ficha (renda, bojo) não apareceu porque a categoria nova não tinha ficha e o passo some (PR13).
Pendências: nenhuma do Pedro.
