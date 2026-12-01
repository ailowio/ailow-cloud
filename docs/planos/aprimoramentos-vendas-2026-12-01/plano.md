# Plano — Aprimoramentos de Vendas (áudio de 01/12/2026, orquestrado)

> Skill `execucao-em-sessoes` · formato igual a `docs/planos/aprimoramentos-voz-2026-11-23/plano.md`.
> Origem: áudio do Pedro de 01/12 (10,7 min, "vendas"). Transcrição local fora do repo (não versionar, não citar).
> App: `D:\apps\ailow-cloud` · **tier B** · harness `D:\apps\harness\PROTOCOLO.md`.
> **Papéis:** Opus 5.5 = orquestrador (planeja, delega, revisa o diff, mede, fecha a onda, PR, merge, deploy até o Approve). Cada sessão = **1 subagente Sonnet**.
> **Sessão paralela:** o áudio de PRODUTOS do mesmo dia é conduzido por outra sessão (plano `aprimoramentos-produtos-2026-12-01`). Fronteira combinada: este plano é dono de `apps/web/src/telas/vendas/**`, `apps/api/src/vendas/**` e `packages/shared/src/vendas-calculos.ts`; NÃO toca `telas/produtos/**`, `Inicio.tsx`, `SeloEstoque`, `GradeAcoes`, `Moldura`, `packages/shared/src/produtos.ts`, `apps/api/src/produtos/**`. Fora da fronteira, só o combinado: `componentes/index.tsx` (funções `TecladoPin` e `Carrinho`) e arquivo novo em `apps/web/src/lib/`.

## Gate (vale para todas as sessões)
- Tipo: UI/front-end (+ 1 prova de API) · Tier B · Regras: TEST-01..08, CODE-*, GIT-*, CI-01, UXM-* (mobile 360 px), DOC-* (CHANGELOG), AUD-24 (só a VN-D12).
- Aceite: o "Pronto quando" de cada sessão + `npm run verify` verde + `bash scripts/e2e.sh` verde no fechamento da onda + `venda-toques.e2e` ≤ 8 toques mantido.

## Decisões (tomadas pelo orquestrador com a autonomia dada pelo Pedro em 01/12; valem para as asserções citadas)
- **D-V1** Teclado do PIN = medidas do Ailow Pulse (`ailow-pulse/apps/web/src/componentes/TecladoPin.tsx`): teclas 64 px, `spacing` 10, dígito `fz` 26, linha de situação reservada (`mih` 44) acima do teclado, teclado físico (dígitos e Backspace), "Apagar" desabilitado sem dígito, ícone `stroke` 1.75. Cores e pontos continuam os do Cloud.
- **D-V2** Card da peça na venda: SKU **sai** do texto visível (continua buscável e no `aria`); no lugar, uma linha por característica com rótulo: "Cor: Preto", "Tamanho: M" (e os demais eixos "Nome: valor"), rótulo `dimmed` + valor `fw 600`.
- **D-V3** Nova venda: ações em **1 linha de 4** (Escanear · Novo produto · Gerenciar · Finalizar; Vendedor vê 3). O botão "Catálogo" sai; acima da busca entra a alternância **Lista | Catálogo** (`SegmentedControl` com ícone, selecionado na cor de ação). Catálogo = o assistente `WizardCatalogo` **embutido na página** (prop nova opcional; uso em modal continua igual — a sessão de Produtos reaproveita o componente).
- **D-V4** Sem estoque suficiente: **toast** vermelho de 5 s (`autoClose: 5000`) via `lib/avisos`, em vez do `Alert` no fim da lista (vale para lista, catálogo e stepper).
- **D-V5** Item vendido mostra "Tamanho: M · Cor: Vermelho" com rótulos explícitos no carrinho, no comprovante, no detalhe da venda e no WhatsApp.
- **D-V6** Celular no fechamento com máscara ao digitar: `(11) 91234-5678`; a API continua recebendo só dígitos (`normalizarCelular` inalterado).
- **D-V7** Desconto em **1 linha**: Nenhum | % | R$, com ícones.
- **D-V8** Pagamento: caminho padrão = **1 forma pelo total** (mostra "Total a pagar R$ X"; escolher a forma com ícone: Dinheiro, Pix, Débito, Crédito). Botão "Adicionar outra forma" abre linhas forma + valor; a soma tem de fechar o total. Cada forma = 1 lançamento (D10/D-A2 inalterados). Cliente, Desconto e Pagamento em seções visuais separadas.
- **D-V9** Detalhe da venda (Gerenciar) ganha **Enviar no WhatsApp** (celular ATUAL do cliente: corrigiu o cadastro, reenvia) e **Imprimir**; ícones em todas as ações do detalhe e do comprovante.
- **D-V10** Imprimir abre escolha **A4 (folha inteira)** | **Térmica 80 mm**; CSS `@page` por formato; layout com loja, nº, data, vendedor, cliente, itens (qtd, nome, tamanho/cor, valor), desconto, total, formas.
- **D-V11** Mensagem do WhatsApp formatada: cabeçalho, `*negrito*` do WhatsApp, 1 item por linha com tamanho/cor, desconto, total, formas, agradecimento; poucos emojis.
- **D-V12** "(est.)" no nome = "estimado", vem de `apps/api/scripts/seed-marcant-via-api.mjs` (6 produtos). O código não escreve nada: corrigir o seed. Renomear os 6 produtos já em produção é **mudança de dado em produção** ⇒ 🚦 Pedro (pela tela Editar produto, ou autoriza explicitamente outro meio).
- **D-V13** Financeiro: provar "refazer" (cancelar + venda nova) ⇒ o saldo do dia conta só a nova; a cancelada fica com entrada + estorno. 2 formas ⇒ 2 lançamentos já está provado (F01).
- Asserções de teste existentes que **podem** mudar (só elas, citando a decisão no commit): `cartao-peca-venda-ui.test.ts` (D-V2), `montar-venda-ui.test.ts` (D-V3/D-V4), `wizard-catalogo-ui.test.ts` (D-V3), `barra-carrinho-ui.test.ts` (D-V5), `refazer.test.ts` só para acrescentar `caracteristicas` ao objeto esperado (D-V5), `teclado-campos.test.ts` só se o campo de celular mudar de tipo (D-V6), E2E que clicam no botão "Catálogo" ou em "Nenhum/Percentual/Reais" ou em forma de pagamento (D-V3/D-V7/D-V8: trocar o seletor, **nunca** o limite de toques). Qualquer outra ⇒ PARAR e relatar.

## Contrato de toda sessão (subagente)
1. **Abrir em camadas:** este Contrato + Decisões + o bloco da sessão + `D:\apps\harness\aprendizado\licoes-ativas.md`. Declarar o gate.
2. **Estado real:** `git -C <worktree> log -1 --oneline` = commit esperado no prompt, senão PARE. `git status` limpo (CRLF não conta).
3. **Regras duras:** sem migração, GRANT, RLS ou schema; sem `git stash`/`checkout`/`reset`/`push`; código só com Write/Edit (nunca `node -e`/heredoc/`sed` — L-0002); não alterar teste fora da lista das Decisões; não ler `.env`, `acervo/`, `transcricoes/`; dependência nova ⇒ PARE; ícone Tabler só depois de conferir que existe em `node_modules/@tabler/icons-react` (3.51.0); não tocar arquivo fora da fronteira. **Se algo disso for inevitável: PARE e relate.**
4. **Test-first:** teste vermelho pelo motivo certo → código → verde. Critério mensurável = código que exercita o comportamento real (L-0017).
5. **Verificar:** `npm run verify` (raiz) verde antes do commit; mexeu em `packages/shared` ⇒ `npm run build:shared` + suíte inteira da API (L-0026). UI ⇒ medir em 360×640 nos 2 temas `scrollWidth ≤ clientWidth` e fim dos elementos vs contêiner que recorta e rodapé fixo (L-0015) + screenshots salvos em `D:\apps\_scratch\vendas-capturas\<sessão>\`.
6. **Portas próprias** (a outra sessão usa 54329/3000/5173): Onda A = banco 54339, API 3010, web 5183; Onda B = 54349/3020/5193. `.dev-data/ambiente.json` da worktree já vem com a porta do banco. Subir: `npm run dev:db`; `npm run dev:seed` (1ª vez); `PORT=<api> npm run dev:api`; `API_URL=http://127.0.0.1:<api> npm run dev -w @ailow/web -- --port <web>`; E2E contra o dev: `E2E_BASE_URL=http://localhost:<web> npm run e2e -w @ailow/web -- <arquivo>`. **Não** rodar `scripts/e2e.sh` (Docker compartilhado: só o orquestrador). Ao parar, liberar as portas de verdade (L-0012) e conferir.
7. **Fechar:** 1 commit Conventional por sessão (corpo cita a sessão e as decisões) + relatório (arquivos, testes novos, evidência colada, medições, dúvidas). Sem PR, sem push, sem escrever no diário.

## Fechamento de onda (orquestrador)
Revisar o diff inteiro (L-0024) → `npm run verify` → combinar a vez com a outra sessão e rodar `bash scripts/e2e.sh` (Git Bash; L-0025) → screenshots 360 → CHANGELOG + versão (número pela ordem de merge, combinado com a sessão de Produtos) → push + PR (template) → CI verde → merge → atualizar o Estado de retomada → lições (MC) se algo falhou.

## Ondas e sessões

### Onda A — Nova venda · branch `feat/vendas-nova-venda-ux` · worktree `D:\apps\_wt-vendas-a`

### VN-A1 — Teclado do PIN no padrão do Pulse
Escopo: `componentes/index.tsx` função `TecladoPin` (usada por `PinTela`, `DefinirPin`, `catalogo/Catalogo.tsx`) conforme D-V1. Reservar a linha de situação sem mudar a API das telas (prop `situacao` opcional).
Pronto quando: teste de fonte/unidade das medidas; E2E/medição em 360×640: altura e largura de cada tecla e o espaçamento iguais aos do Pulse (±1 px; medir os dois apps rodando ou usar os valores do código do Pulse) nos 2 temas; teclado físico digita o PIN; `acesso`/PIN E2E verdes.
Não fazer: lógica de PIN/bloqueio, cores.

### VN-A2 — Card da peça sem SKU, com Cor e Tamanho
Escopo: `telas/vendas/CartaoPecaVenda.tsx`, `pecaDe` em `MontarVenda.tsx`, `carrinho.ts` (`ItemVenda` ganha as características estruturadas: lista `{rotulo, valor}`, preenchida dos eixos ou de tamanho/cor; `aoCodigo` do scanner também). D-V2.
Pronto quando: teste do card: não renderiza o código; renderiza "Cor:" e "Tamanho:" com os valores; produto com eixos extras mostra cada eixo; 360 px sem estouro nos 2 temas; screenshot.
Não fazer: stepper/preço (V02 já feito), busca.

### VN-A3 — Ações em 1 linha + Lista | Catálogo
Escopo: `MontarVenda.tsx` (ações D-V3, `GradeAcoes cols={4}` — não alterar `GradeAcoes`; se não couber em 360 sem mexer nele, PARE e relate), `WizardCatalogo.tsx` (prop opcional para renderizar embutido, sem `Modal`; padrão continua modal). Preferência Lista/Catálogo pode ficar em memória da tela.
Pronto quando: E2E: Dono vê 4 ações numa linha (mesmo `top` ±2 px), Vendedor 3; alternar Catálogo mostra o assistente na página e escolher peça põe no carrinho; voltar a Lista mantém o carrinho; `venda-toques.e2e` ≤ 8; 360 nos 2 temas; screenshots das 2 visões.
Não fazer: lógica do assistente (passos/filtros).

### VN-A4 — Aviso de sem estoque em toast de 5 s
Escopo: `MontarVenda.tsx` (`aviso` → `lib/avisos` com 5 s; conferir a assinatura de `avisarErro`; se precisar de parâmetro de duração, acrescentar opcional sem mudar o padrão), também quando a escolha vem do catálogo. D-V4.
Pronto quando: E2E: peça com 1 em estoque, tentar a 2ª ⇒ toast visível dentro da viewport (sem rolar) com a mensagem; some entre 4,5 e 6 s; nenhum `Alert` de estoque no fim da lista.
Não fazer: regra de estoque.

### VN-A5 — Carrinho com "Tamanho: M · Cor: Vermelho"
Escopo: `componentes/index.tsx` função `Carrinho` + `TelaCarrinho.tsx` + `BarraCarrinho.tsx` se mostrar detalhe; usa as características de VN-A2. D-V5.
Pronto quando: teste: linha do item mostra rótulos "Tamanho:" e "Cor:" com valor em destaque; 360 nos 2 temas; screenshot com 2 itens.
Não fazer: detalhe da venda/comprovante (Onda C).

### Onda B — Fechamento · branch `feat/vendas-fechamento` · worktree `D:\apps\_wt-vendas-b`

### VF-B1 — Máscara do celular
Escopo: `apps/web/src/lib/mascara-celular.ts` (novo, puro, com testes) + `Fechamento.tsx`. D-V6. Placeholder `(11) 91234-5678`, `inputMode="tel"`.
Pronto quando: testes: dígitos parciais (2, 3, 7, 11), colar com +55/espaços/traço, apagar no meio, mais de 11 dígitos corta; E2E: digitar 11 dígitos mostra formatado e a venda fecha com o cliente certo.
Não fazer: tela de Clientes.

### VF-B2 — Desconto em 1 linha com ícones
Escopo: `Fechamento.tsx` (D-V7). Mesmas regras de validação.
Pronto quando: teste/E2E: 1 linha (mesmo `top` ±2 px dos 3 botões) em 360; percentual e reais continuam calculando (E2E com desconto existente verde).
Não fazer: regra de desconto (`packages/shared`).

### VF-B3 — Pagamento: 1 forma por padrão, "Adicionar outra forma", seções separadas
Escopo: `Fechamento.tsx` (+ componente novo em `telas/vendas/` se ajudar). D-V8. Ícones nas formas (conferir nomes no Tabler instalado).
Pronto quando: E2E: venda Pix pelo total em ≤ 8 toques (`venda-toques.e2e`); venda em 2 formas (Pix + Dinheiro) com valores somando o total ⇒ comprovante com as 2 e 2 lançamentos no Financeiro do dia; soma diferente do total bloqueia Finalizar com mensagem; 360 nos 2 temas com o rodapé fixo (Finalizar) sem cobrir campo (L-0015); screenshots.
Não fazer: API de vendas.

### VF-B4 — Prova: refazer venda deixa o financeiro certo
Escopo: `apps/api/test/financeiro-integracao.test.ts` (acrescentar caso; não alterar os existentes). D-V13.
Pronto quando: teste: venda A (Pix) → cancelar → venda B (Pix) ⇒ A tem entrada + estorno, B tem 1 entrada, saldo do dia = total de B; lacuna real ⇒ teste vermelho + correção mínima (sem schema) ou PARE se exigir schema.
Não fazer: UI.

### Onda C — Pós-venda · branch `feat/vendas-pos-venda` · worktree nova da `origin/main` após A ou B mergeada

### VP-C1 — Mensagem do WhatsApp formatada
Escopo: `packages/shared/src/vendas-calculos.ts` (`textoDoComprovante` com itens com tamanho/cor, desconto, formas, nome da loja se disponível na sessão) + chamadas em `Comprovante.tsx`. D-V11, D-V5.
Pronto quando: testes do texto (1 item, 2 itens, com desconto, 2 formas, nome com acento); link `wa.me` codificado; suíte da API e `build:shared` verdes.

### VP-C2 — Detalhe da venda: reenviar no WhatsApp e imprimir; ícones
Escopo: `DetalheVenda.tsx`, `Comprovante.tsx` (ícones em Imprimir, Cancelar, Nova venda). Conferir se `GET /vendas/:id` devolve o celular ATUAL do cliente (join em clientes); se devolver o da época e exigir mudar a API, mudança mínima em `apps/api/src/vendas/**` com teste. D-V9.
Pronto quando: E2E: venda finalizada → editar celular do cliente → detalhe da venda → link do WhatsApp usa o celular novo; detalhe tem Imprimir; venda cancelada não oferece WhatsApp.

### VP-C3 — Impressão A4 e térmica
Escopo: componente de impressão em `telas/vendas/` + CSS de impressão do próprio componente; escolha do formato no toque em Imprimir (Comprovante e Detalhe). D-V10.
Pronto quando: E2E com `page.pdf()` (Chromium): A4 = 1 página com loja, itens com tamanho/cor, total e formas; térmica = largura 80 mm; nada de botão/navegação no papel (`nao-imprimir`); screenshots dos 2 PDFs.

### VP-C4 — "(est.)" fora do seed
Escopo: `apps/api/scripts/seed-marcant-via-api.mjs`: nomes sem "(est.)"; se o "estimado" for informação útil, comentário no código. D-V12. Produção: 🚦 Pedro.
Pronto quando: `grep "(est.)"` no repo = 0; script roda em `--dry-run`.

## Ordem e paralelismo
Onda A ∥ Onda B (arquivos disjuntos, portas próprias, até 2 subagentes ao mesmo tempo). Dentro da onda: sessões em série na mesma worktree. Onda C começa quando a 1ª entre A e B for mergeada (base `origin/main` nova). Depois de cada merge, a outra onda rebaseia antes do PR.

## Modelo do prompt do subagente
```text
Sessão <ID> — <título> (plano "Aprimoramentos de Vendas 01/12").
Worktree: <abs> · commit esperado no topo: <sha> (se não for, PARE).
Plano: D:\apps\_wt-vendas-a\docs\planos\aprimoramentos-vendas-2026-12-01\plano.md
Leia SÓ: Decisões, Contrato, "### <ID>". Portas: <db>/<api>/<web>.
Regras duras do Contrato §3 valem integralmente. Se inevitável: PARE e relate.
Ao terminar: 1 commit + relatório (arquivos, testes, evidência, medições, dúvidas).
```

### Estado de retomada — 2026-12-01 (sobrescrever a cada fechamento)
- **Concluído e em produção na v1.10.0** (deploy único com o plano de Produtos; run 46768660210, success, tag em `fb6fd1d`; `/health` ok e bundle com as telas novas conferidos por fora).
- Onda A (#57): VN-A1..A5 + VP-C4 (seed sem "(est.)") + correção da página que rolava (VisuallyHidden). Onda B (#56): VF-B1..B4. Onda C (#59): VP-C1..C3 + data do comprovante no fuso de São Paulo. Correção pós-plano (#61, entrou via #60): catálogo da venda carrega todas as páginas de produtos.
- **Pendente do Pedro:** renomear os 6 produtos de produção com "(est.)"; validar no celular a impressão térmica real (altura estimada), o PIN e o toast de 5 s.
- Lições: L-0012 (rec. 6), L-0015 (rec. 5), L-0051 (credenciais de dev impressas), L-0052 (tela usava só a 1ª página do cursor).
