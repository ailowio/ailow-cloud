# Plano — Aprimoramentos de Produtos do áudio de 01/12/2026 (orquestrado)

> Skill `execucao-em-sessoes` · diário em `diario/ATUAL.md` (nesta pasta).
> Origem: áudio do Pedro "Aprimoramento ailow Cloud produtos" (20 min) + tabela de medidas da Marcant (imagem). Transcrição local fora do repo: `D:\apps\_scratch\aprimoramento-cloud\transcript.md` (não versionar).
> App: `D:\apps\ailow-cloud` · **tier B** · harness `D:\apps\harness\PROTOCOLO.md`.
> **Papéis:** Opus 5.5 = orquestrador (planeja, delega, revisa o diff, mede, fecha a onda, mergeia e implanta). Cada sessão = **1 subagente Sonnet**. No máximo 2 em paralelo.
> **Outra sessão em paralelo:** áudio de VENDAS (sessão `apps-15`, plano `docs/planos/aprimoramentos-vendas-2026-12-01/`). Fronteira: este plano é dono de `apps/web/src/telas/produtos/**`, da seção de estoque do `Inicio.tsx`, de `packages/shared/src/produtos.ts`/`eixos-grade*` e de `apps/api/src/produtos/**`. **Não alterar** `apps/web/src/telas/vendas/**` nem `apps/api/src/vendas/**` (só importar). `componentes/` compartilhados (GradeAcoes, SeloEstoque, Moldura): avisar o orquestrador antes. Portas deste plano: 54329/3000/5173 e o Docker do `scripts/e2e.sh` (revezado com a outra sessão).

## Decisões do Pedro (01/12, registradas)
- **D-P1** Modelagem (Slim/Plus) vira **eixo de grade da categoria** (ADR 019): multiplica variações como tamanho/cor e só existe nas categorias ligadas a ele. O campo `porte` do produto deixa de ser obrigatório (migração só afrouxa; produtos antigos mantêm o valor). ADR 020.
- **D-P2** Custo: **custo geral + ajuste por variação** (coluna nova de custo no SKU, vazia = usa o geral); editável depois no produto. ADR 020.
- **D-P3** Tabela de medidas da Marcant: **consultável** no detalhe do produto e em Gerenciar produtos (não no catálogo público). Tamanhos alinhados: 38 PP, 40 P, 42 M, 44 G, 46 GG, 48 XG, 50 XGG, 52, 54; medidas em cm: embaixo do busto, busto (sobre os seios), cintura, quadril.
- **D-P4** Deploy: Pedro autorizou o orquestrador a **aprovar** o deploy desta versão (exceção à L-0027, registrada no PR e no diário; vale só para esta entrega).
- **D-P5** Filtro "abaixo do mínimo" **não** entra em Filtros: o atalho usa a aba "Abaixo do mínimo" que já existe em Produtos.
- **D-P6** Merge: o orquestrador mergeia cada PR com CI verde (pedido explícito do Pedro em 01/12).
- **D-P7** (orquestrador, a partir do pedido do Pedro de trocar a lista nativa): o helper `aplicarFiltros` de `produtos-filtros.e2e.ts` troca `selectOption` pela escolha na lista do app (só a mecânica, nenhuma asserção). PR13: em vez de mudar 4 E2E existentes, o passo de ficha segue pulado sem ficha e o passo "Nome" ganha "Acrescentar características".
- **D-P8** (pedido do Pedro, "um quarto botão"): `produtos-crud.e2e.ts` passa a exigir 4 ações na grade de Produtos do Dono (só a contagem e o nome do teste).
- **D-P9** (orquestrador, sob a delegação de 01/12; adendo ao ADR 020): `valores_eixo.codigo` opcional (1–3 caracteres) para o sufixo do QR, para que "Slim"/"Plus" tenham nome legível com código SLI/PLU. Descartadas: código derivado do nome (muda ao renomear, colide) e siglas no nome (perde a legibilidade).
- Asserções de teste existentes que **podem** mudar (e só elas, citando a decisão no commit): as que fixam `porte` obrigatório (D-P1), o texto/ordem das ações do detalhe (PR01), o rótulo do passo "Quantas peças?" (PR12) e o `SegmentedControl` Lista|Catálogo (PR03). Qualquer outra ⇒ PARAR e relatar.

## Contrato de toda sessão (subagente)
1. **Abrir em camadas:** este Contrato + o bloco da sessão + Estado de retomada + `D:\apps\harness\aprendizado\licoes-ativas.md`. Declarar o gate (tipo, tier B, IDs, critérios).
2. **Estado real:** `git -C <worktree> log -1 --oneline` = commit esperado no prompt, senão PARE. `git status` limpo (CRLF não conta).
3. **Regras duras:** sem migração, GRANT, RLS ou schema **fora da PR04/PR05**; sem `git stash`/`checkout`/`reset`; código só com Write/Edit (nunca `node -e`/heredoc/sed — L-0002); não alterar teste fora da lista das Decisões; não ler `.env`/`acervo/`/`transcricoes`; dependência nova só com versão conferida na doc oficial. **Se algo disso for inevitável: PARE e relate.**
4. **Test-first:** teste vermelho pelo motivo certo → código → verde. Critério mensurável = evidência de código que exercita o comportamento real (L-0017).
5. **Verificar:** `npm run verify` (raiz) verde antes do commit; mexeu em rota/contrato/`packages/shared` ⇒ suíte inteira da API + `npm run build:shared` (L-0026). UI ⇒ medir em 360×640 nos 2 temas `scrollWidth ≤ clientWidth` e o fim dos elementos contra o contêiner que recorta (L-0015) + screenshot na scratchpad.
6. **Servidores:** usar só as portas 54329/3000/5173; ao parar, liberar as portas de verdade (L-0012).
7. **Fechar:** 1 commit Conventional (corpo cita a sessão e as decisões) + relatório (arquivos, testes novos, evidência colada, dúvidas). Não dar push, não abrir PR, não escrever no diário.

## Fechamento de onda (orquestrador)
Revisar o diff inteiro (L-0024) → `npm run verify` → `bash scripts/e2e.sh` (L-0025; avisar a sessão de vendas antes) → CHANGELOG → push + PR (template) → CI verde → merge → Estado de retomada → lições (MC).

## Ondas e sessões

### Onda 1 — Detalhe e estoque · branch `fix/produtos-detalhe-estoque` (paralela à Onda 2)

### PR01 — Ações no topo do detalhe + Chegou/Ajustar funcionando
Escopo (`DetalheProduto.tsx`): a grade de ações do Dono (Editar, Chegou mercadoria, Ajustar estoque, Arquivar) sobe para **logo abaixo do nome/preço**, antes da lista de variações. **Bug:** com 2+ variações, tocar em Chegou/Ajustar só escreve "Toque na variação…" lá no alto, fora da tela (128 variações) e parece que o botão não funciona. Correção: tocar abre um **seletor de variação** visível (folha/modal com busca por tamanho/cor quando > 8), e escolher abre a `SkuFolha` na ação certa.
Pronto quando: E2E com produto de ≥ 20 variações: tocar "Ajustar estoque" mostra o seletor dentro da viewport 360×640, escolher uma variação abre a folha com "Ajustar para mais" marcado e lançar +1 muda o saldo; idem "Chegou mercadoria"; produto de 1 variação abre a folha direto; ações visíveis sem rolar (bounding box dentro da viewport).
Não fazer: visual da `SkuFolha` (PR02).

### PR02 — Folha de estoque: 3 ações numa linha com ícones
Escopo (`SkuFolha.tsx`): "Chegou mercadoria (+)", "Ajustar para mais (+)", "Tirar do estoque (−)" hoje em 3 linhas → **uma linha só**, botões com ícone e rótulo curto (mesmo padrão já corrigido em outra tela: procure o precedente em `telas/` antes de criar um novo, e reaproveite). Alvo de toque ≥ 44 px.
Pronto quando: teste de UI com as 3 opções e a selecionada; 360 px nos 2 temas sem rolagem horizontal e os 3 botões com o mesmo `top` (mesma linha); screenshot.
Não fazer: regras de saldo.

### PR03 — Lista | Catálogo: selecionado azul e ícones
Escopo (`FiltrosProdutos.tsx` `BarraProdutos`): opção selecionada em **azul** da ação (`--ailow-acao`, contraste AA do texto), separação visual clara, ícone de lista e de catálogo (conferir nomes em `@tabler/icons-react` instalado).
Pronto quando: teste confere ícones e a cor do selecionado; contraste ≥ 4,5:1 nos 2 temas (`tema/contraste.ts`); screenshot.

### Onda 2 — Banco e API · branch `feat/produtos-modelagem-custo-api` (paralela à Onda 1)

### PR04 — ADR 020 + modelagem como eixo e custo por variação (banco/API)
Escopo: ADR 020 (contexto, decisão D-P1/D-P2, alternativas descartadas: porte como atributo do produto; custo por tamanho). Migração nova (expand): `produtos.porte` `DROP NOT NULL` (CHECK mantido); `skus.custo_centavos integer NULL CHECK (>= 0)` + GRANT de coluna como as anteriores. Contratos em `packages/shared/src/produtos.ts`: `porte` opcional na criação/edição; SKU com `custo_centavos` opcional (criação, edição por SKU, retorno só ao Dono — RF-PRO-07). API: criar/editar/listar respeitam; custo efetivo do SKU = `COALESCE(sku, produto)` onde o custo é lido (conferir `compras/compras.ts`; não mudar o comportamento de compras). OpenAPI regerado. Eixo "Modelagem" (Slim, Plus) na biblioteca: incluir no seed de estrutura e propor como a empresa existente o ganha (ex.: botão "criar eixo Modelagem" na UI da Onda 5); **dado em produção por migração ⇒ PARE e relate**.
Pronto quando: testes de integração: criar produto sem porte; com porte (legado) continua; SKU com custo próprio e sem (herda); Vendedor não recebe custo de SKU; isolamento entre 2 empresas; down migration testada; `lint:openapi` e `openapi.test.ts` verdes; conferir FKs/CHECKs/GRANTs/triggers das tabelas tocadas (L-0020).

### PR05 — Tabela de medidas por empresa (banco/API)
Escopo: tabela `medidas_tamanho` (empresa_id, tamanho, medida ∈ {embaixo_busto, busto, cintura, quadril}, min_cm, max_cm, RLS forçada, `isolamento_empresa`, GRANT para `ailow_app`, UNIQUE (empresa, tamanho, medida)); `GET /medidas-tamanho` (Dono e Vendedor) e `PUT /medidas-tamanho` (só Dono, substitui a tabela inteira, validação min ≤ max, 0–300 cm); contrato no shared; OpenAPI. Valores da Marcant (D-P3) no `seed-estrutura-marcant.ts` (só estrutura; rodar em produção só no fechamento, com `EMPRESA_ID` confirmado).
Pronto quando: integração: PUT/GET, Vendedor não grava (403), validação, isolamento entre 2 empresas.

### Onda 3 — Início, lista e Gerenciar · branch `feat/produtos-inicio-gerenciar`

### PR06 — Início: "abaixo do mínimo" recolhido + atalho filtrado
Escopo (`Inicio.tsx`, seção dos alertas `/estoque/alertas`): **recolhido por padrão** numa linha estreita "N itens abaixo do mínimo" com seta; tocar expande; itens expandidos com visual mais limpo (nome, tamanho·cor, selo atual/mínimo). "Ver produtos" abre `/produtos` **já na aba Abaixo do mínimo** (parâmetro de rota, D-P5); Voltar volta à Início.
Pronto quando: E2E: com 4 SKUs abaixo do mínimo a Início mostra 1 linha (altura ≤ 56 px) e expande ao tocar; "Ver produtos" cai em Produtos com a aba Abaixo do mínimo ativa; sem alertas, a linha some.

### PR07 — Filtros com listas bonitas (não nativas)
Escopo (`FiltrosProdutos.tsx`): os 2 `NativeSelect` (categoria, cor) viram escolha na própria UI do app (lista de opções em botões/chips dentro do painel de filtros, ou `Select`/`Combobox` do Mantine 9 — conferir a doc), com a amostra de cor, alvo ≥ 44 px, acessível por teclado.
Pronto quando: E2E filtrando por categoria e por cor continua verde; teste reprova `NativeSelect` no arquivo; 360 px nos 2 temas; screenshot.

### PR08 — 4º botão "Gerenciar produtos" + eixos explicados
Escopo: em Produtos (Dono), 4º botão **Gerenciar produtos** abre a tela/modal de **Categorias, Tamanhos, Cores, Eixos** (o mesmo `ConfigEixosGrade`/`ConfigCategorias`/`ConfigOpcoesGrade` que hoje só se alcança por Produto › Editar › engrenagem); a mesma tela também a partir de **Configurações › Categorias**. Textos simples: o que é um eixo ("uma escolha a mais que gera variações, como Taça do sutiã: A, B, C, D") e o que é a ficha da categoria (renda, bojo: não gera variação).
Pronto quando: E2E: Produtos › Gerenciar produtos abre as 4 abas; Configurações › Categorias chega na mesma tela; a 4ª ação cabe na grade a 360 px (L-0015).

### PR09 — Catálogo de Produtos com o mesmo wizard da venda
Escopo (`CatalogoProdutos.tsx`): visão Catálogo navega como na Nova venda (categorias em widgets → produtos da categoria → detalhe), reaproveitando `vendas/wizard-catalogo.ts`/`icone-categoria.ts` **por importação** (não editar arquivos de `vendas/`); sem carrinho; respeita filtros e busca.
Pronto quando: E2E: Catálogo mostra as categorias, tocar abre os produtos dela e tocar no produto abre o detalhe; Voltar recua um nível; 360 px; screenshot.

### Onda 4 — Assistente de Novo produto · branch `feat/produtos-novo-assistente` (paralela à Onda 3)

### PR10 — "Tamanho único" exclusivo
Escopo (`PassosGrade.tsx`/`NovoProduto.tsx`): marcar Tamanho único desmarca todas as letras e numerações; marcar qualquer outro desmarca Tamanho único.
Pronto quando: testes das 2 direções (função pura) + E2E do passo.

### PR11 — Markup padrão 100%
Escopo: sem markup configurado na empresa (0), o assistente sugere **100%**; com markup configurado, usa o da empresa. Constante única no shared.
Pronto quando: testes: empresa 0 ⇒ preço = 2× custo; empresa 50% ⇒ 1,5×.

### PR12 — Passo de estoque claro + rascunho salvo a cada linha
Escopo: o passo 9 diz o que pede: título "Estoque inicial e mínimo"; cabeçalho explicando "Quantas peças tem agora" e "Avisar quando ficar abaixo de (limite de estoque)". **Rascunho:** cada linha preenchida é gravada no aparelho (localStorage por empresa+usuário, sem custo de dado sensível além do que o Dono já vê); ao reabrir Novo produto com rascunho, oferecer "Continuar de onde parou" ou "Começar de novo"; salvar com sucesso apaga o rascunho.
Pronto quando: E2E: preencher 3 linhas, recarregar a página, reabrir ⇒ as 3 linhas voltam; salvar ⇒ rascunho some; testes da função de rascunho (versão, expiração 7 dias).

### PR13 — Ficha da categoria (renda, bojo) no assistente
Escopo: hoje o passo "O que ela tem?" **some** quando a categoria não tem ficha (categoria nova "Sutiã" do Pedro). Mostrar o passo para toda categoria; sem ficha, explicar e permitir **acrescentar** característica ali mesmo (grava na categoria pela API que já existe — conferir; se não existir rota, PARE e relate).
Pronto quando: E2E: categoria sem ficha mostra o passo; acrescentar "Bojo" grava na categoria e aparece marcado; produto salvo com o atributo.

### Onda 5 — Modelagem, custo e medidas na tela · branch `feat/produtos-modelagem-custo-ui` (depois das Ondas 2 e 4)

### PR14 — Modelagem no assistente e no produto
Escopo: passo "Nome e porte" vira "Nome"; Slim/Plus aparece como passo de eixo só quando a categoria tem o eixo Modelagem; detalhe/lista/editar deixam de mostrar porte nulo; ação para criar o eixo Modelagem pronto (Slim, Plus) em Gerenciar produtos.
Pronto quando: E2E: categoria sem Modelagem não pergunta; com Modelagem, Slim+Plus dobram as variações; produto legado com porte continua exibindo.

### PR15 — Custo por variação
Escopo: passo "Quanto custou?": custo geral + "Custos diferentes por variação" (lista das variações, muda só as que diferem); detalhe/editar do produto edita o custo de uma variação.
Pronto quando: E2E: 4 variações, 1 com custo diferente ⇒ API grava só essa; editar depois muda; Vendedor não vê custo.

### PR16 — Tabela de medidas consultável
Escopo: botão "Tabela de medidas" no detalhe do produto (se a empresa tiver medidas) e aba em Gerenciar produtos para ver/editar; tabela legível a 360 px (tamanho × medidas, "a" entre min e max, nota "busto sobre os seios").
Pronto quando: E2E Dono edita uma faixa e o Vendedor vê; 360 px sem rolagem horizontal da página (a tabela pode rolar dentro do próprio contêiner); screenshot.

## Ordem e paralelismo
Onda 1 ∥ Onda 2 → Onda 3 ∥ Onda 4 → Onda 5 → fechamento (versão, tag, deploy, seed da estrutura/medidas na empresa Marcant em produção com `EMPRESA_ID` confirmado, `/health`). Serial dentro da onda. Worktree manual por onda (`git worktree add -b <branch> D:\apps\_wt-prod-<n> <commit>`; L-0031).

## Modelo do prompt do subagente
```text
Sessão PRnn — <título> (plano "Aprimoramentos produtos 01/12").
Worktree: <abs> · commit esperado no topo: <sha> (se não for, PARE).
Plano: <worktree>\docs\planos\aprimoramentos-produtos-2026-12-01\plano.md
Leia SÓ: Decisões, Contrato, "### PRnn", Estado de retomada.
Regras duras do Contrato §3 valem integralmente. Se inevitável: PARE e relate.
Ao terminar: 1 commit + relatório (arquivos, testes, evidência, dúvidas). Não escreva no diário.
```

### Estado de retomada — 2026-12-01 (sobrescrever a cada sessão)
- **Todas as 16 sessões concluídas** e na main: #52 (Onda 2), #53 (CVE), #54 (Onda 1), #55 (Onda 4), #58 (Onda 3), #60 (Onda 5 + fecho, CHANGELOG 1.10.0). Próximo: tag v1.10.0 → Publicar imagens → Deploy (Approve pelo orquestrador, D-P4).
- Pendências do Pedro: carregar a tabela de medidas da Marcant em produção (aba Medidas ou seed com `EMPRESA_ID` confirmado: o seed também recria o vínculo categoria-eixos, então não foi rodado); criar o eixo Modelagem pelo botão e ligá-lo às categorias; revisar D-P9 (adendo do ADR 020).
- (histórico) #53 (fix CVE cross-spawn/libcrypto3) mergeado na main `01bd696`.
- Onda 1 (PR01–03) = PR #54 aberto (`_wt-prod-1`, main já incorporada); Onda 2 (PR04–05) = PR #52 aberto (`_wt-prod-2`, main já incorporada). Re-run do CI e merge pendentes.
- Onda 4 (`_wt-prod-4`, base na Onda 2): PR10, PR11 e PR12 commitados, sem push; PR13 em andamento. E2E desses não rodou localmente (só no CI).
- Onda 3 (`_wt-prod-3`, base na Onda 1): PR06 em andamento; faltam PR07–09. Onda 5 (PR14–16) e o fechamento (CHANGELOG, tag, deploy com Approve pelo orquestrador, D-P4) ainda não começaram.
- Lições a registrar: L-0002 violada 2× (sed, heredoc) por subagentes; `scripts/dev-parar.mjs` com SyntaxError relatado (não conferido).
