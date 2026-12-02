# Diário ativo — Aprimoramentos gerais 01/12 (as 3 últimas entradas)

> Quem escreve: **o orquestrador**, a partir do relatório do subagente e do diff revisado. Entrada ≤ 2 KB; passou de 3 entradas, mover as antigas (sem editar) para `ARQUIVO-*.md`.

### Clientes, padronização e v1.13.0 · 2026-12-02 — Opus 5.5 · orquestrador
Feito: Pedro autorizou o commit da S07; o orquestrador renomeou a migração para depois da já aplicada `…130000` (senão o deploy falharia) e integrou a main; S08 (ViaCEP), S09 (tela), SU1 (barra Catálogo|Lista|Filtros) e SU2 (selo "!") — pedidos de 02/12. PRs #84, #85; CHANGELOG 1.13.0. Os 48 itens do áudio entregues.
Achados: ViaCEP responde CEP inexistente com 200 + `{"erro":"true"}` (conferido com consulta real).
Pendências do Pedro: texto do aviso LGPD; conferências no celular.

### Compras, padrão de busca e v1.12.0 · 2026-12-02 — Opus 5.5 · orquestrador
Feito: S24, S25, S28–S35, SV1 e 4 sessões de estabilidade (SE1–SE4); PRs #73–#80; CHANGELOG 1.12.0. 47 de 48 itens do áudio entregues; falta Clientes G2/G3 (S07–S09), parado pela negação do commit da S07.
Achados: corrida de teste em Etiquetas (não era lentidão do app); grade do Início "pisca" na ordem padrão antes da ordem salva (observação de produto).
Falhas e aprendizado: L-0053 (branch apagado com merge falho), L-0054 (testes novos quebrando na integração), L-0055 (subagente matou o proxy do Docker; lição ativa 9 atualizada); limite de uso de 5 h interrompeu 2 sessões (retomadas).
Pendências do Pedro: autorizar o commit da S07 (Clientes); conferir no celular o teclado (A1/A2/A4).

### Execução e v1.11.0 · 2026-12-02 — Opus 5.5 · orquestrador
Feito: 24 sessões Sonnet (≤ 2 em paralelo, 1 módulo cada) em 8 PRs (#64–#71); CHANGELOG 1.11.0. Decisões D-G14..D-G19 (no plano).
Achados: API sem `sku.eixos` (3º eixo vendia a variação errada) — corrigido; "?" do WhatsApp era emoji recente (🧾) sem glifo; VN-A4 media com 2 relógios (teste, não app); placeholder herdava 28 px dos campos de dinheiro.
Falhas e aprendizado: subagentes usaram `sed` 2× (L-0002); commit da S07 negado pelo classificador (Clientes parado, decisão do Pedro); testes novos de sessões paralelas quebraram na integração (texto mudado por outra sessão; Nova venda passou a abrir no Catálogo) — corrigidos pelo orquestrador; o orquestrador apagou o branch do #69 no mesmo comando de um merge que falhou (PR fechado, reaberto); `vite preview` do `e2e.sh` fica órfão sempre (L-0012).
Pendências do Pedro: autorizar o commit da S07 (Clientes).
