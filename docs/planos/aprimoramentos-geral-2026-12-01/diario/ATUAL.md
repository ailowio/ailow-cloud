# Diário ativo — Aprimoramentos gerais 01/12 (as 3 últimas entradas)

> Quem escreve: **o orquestrador**, a partir do relatório do subagente e do diff revisado. Entrada ≤ 2 KB; passou de 3 entradas, mover as antigas (sem editar) para `ARQUIVO-*.md`.

### Execução e v1.11.0 · 2026-12-02 — Opus 5.5 · orquestrador
Feito: 24 sessões Sonnet (≤ 2 em paralelo, 1 módulo cada) em 8 PRs (#64–#71); CHANGELOG 1.11.0. Decisões D-G14..D-G19 (no plano).
Achados: API sem `sku.eixos` (3º eixo vendia a variação errada) — corrigido; "?" do WhatsApp era emoji recente (🧾) sem glifo; VN-A4 media com 2 relógios (teste, não app); placeholder herdava 28 px dos campos de dinheiro.
Falhas e aprendizado: subagentes usaram `sed` 2× (L-0002); commit da S07 negado pelo classificador (Clientes parado, decisão do Pedro); testes novos de sessões paralelas quebraram na integração (texto mudado por outra sessão; Nova venda passou a abrir no Catálogo) — corrigidos pelo orquestrador; o orquestrador apagou o branch do #69 no mesmo comando de um merge que falhou (PR fechado, reaberto); `vite preview` do `e2e.sh` fica órfão sempre (L-0012).
Pendências do Pedro: autorizar o commit da S07 (Clientes).

### Planejamento · 2026-12-01 — Opus 5.5 · orquestrador
Feito: áudio de 21 min transcrito (AssemblyAI, fora do repo); 48 itens em 8 módulos, rastreados até o minuto da fala; 35 sessões em 5 ondas de pares paralelos; decisões D-G1..D-G10 do Pedro e D-G11..D-G13 do orquestrador.
Achados: `autoComplete="off"` já é exigido em todo campo e a barra do teclado ainda aparece (Chrome do Android ignora `off`; S02 pesquisa o meio suportado). O SGI Copel consulta CEP no ViaCEP por função autenticada, sem credencial: o Cloud segue o mesmo desenho pela própria API (D-G13). Worktrees da rodada anterior (`_wt-prod-*`, `_wt-seg`, `_wt-produtos-plano`) removidas: PRs já mergeados.
Pendências do Pedro: nenhuma.
