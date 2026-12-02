# Plano — Aprimoramentos gerais do áudio de 01/12/2026 (noite, orquestrado)

> Skill `execucao-em-sessoes` · diário em `diario/ATUAL.md` (nesta pasta).
> Origem: áudio do Pedro de 21 min testando a v1.10.0 em produção, módulo a módulo. Transcrição local fora do repo: `D:\apps\_scratch\aprimoramento-geral\transcript.md`; backlog estruturado: `D:\apps\_scratch\aprimoramento-geral\prompt-estruturado.md` (não versionar).
> App: `D:\apps\ailow-cloud` · **tier B** · harness `D:\apps\harness\PROTOCOLO.md`.
> Contexto: última rodada antes da **fase de testes com o cliente na loja**. Pedro: "nenhuma dessas alterações deve ser esquecida".
> **Papéis:** Opus 5.5 = orquestrador (planeja, delega, revisa o diff, mede, abre PR, mergeia, implanta). Cada sessão = **1 subagente Sonnet**, **um módulo só**; **no máximo 2 em paralelo**, em worktrees e faixas de porta diferentes.

## Decisões do Pedro (01/12, noite, registradas)
- **D-G1** Autonomia total nesta rodada: PR, merge, deploy **e Approve do deploy** pelo orquestrador (exceção à L-0027, só para esta rodada).
- **D-G2** CPF guardado como o celular (só dígitos, dígitos verificadores validados, RLS por empresa); **mascarado na lista**, completo na ficha/edição. Opcional agora (obrigatório só no fiscal, fora desta rodada).
- **D-G3** CEP pelo **ViaCEP** com as boas práticas e o conhecimento do repositório (decisão técnica delegada; ver D-G13).
- **D-G4** Detalhe do produto: ações › **Ajuste de estoque** › variações › **QR code** › **Histórico (último)**.
- **D-G5** Relatório de compras mostra também os pedidos **enviados** (não recebidos), com **selo diferenciando** "A receber" de "Recebido".
- **D-G6** Novo cliente: só **nome e celular obrigatórios**; "Mais dados" (CPF, aniversário, endereço) **recolhido**; Editar mostra tudo.
- **D-G7** Horário comercial padrão: **9h às 17h, segunda a sábado** (domingo fechado), editável por dia da semana.
- **D-G8** Avisos de ponto (badge no ícone de Pessoas): (a) dentro do expediente do dia e sem entrada batida ⇒ "bata seu ponto"; (b) a partir de **15 min antes do fim do expediente daquele dia**, com entrada e sem saída ⇒ "lembre de marcar a saída". Ex.: dia que fecha 16h ⇒ 15h45; dia que fecha 17h ⇒ 16h45.
- **D-G9** Contas a receber lista **todas** as vendas: à vista já como recebidas (a maioria das vendas é à vista; não há boleto nem promissória); a prazo, abertas.
- **D-G10** No "Confira e salve" do pedido de compra, "mudar a descrição" = **trocar a referência (SKU/variação)** do item; também quantidade e valor.

## Decisões do orquestrador (sob a delegação D-G1)
- **D-G11** Ondas em pares paralelos de módulos disjuntos (ver "Ordem"). Deploy intermediário ao fim da Onda 2 (v1.11.0) e final (v1.12.0).
- **D-G12** Asserções de teste existentes que **podem** mudar (só elas, citando o item no commit): as que fixam exatamente o que o áudio mandou mudar — rótulo "Corrigir nome ou celular" (G1), visão inicial Lista da Nova venda (C1), ícones do desconto (C2), formato do comprovante (C3/C4) e do texto do pedido (D6), "Mexer no estoque" (B6), ordem do detalhe do produto (B5), grade 3×2 de Produtos (B7), Contas a receber só com abertas (E4), relatório de compras só com recebidos (D10). Qualquer outra ⇒ PARAR e relatar.
- **D-G13** ViaCEP **pela nossa API** (`GET /cep/{cep}`, autenticada): o navegador continua falando só com a própria origem (CSP/`connect-src` intactos, mesmo padrão do SGI, que consulta CEP por Edge Function autenticada); timeout curto, só o CEP sai do sistema (nenhum dado do cliente), erro do ViaCEP vira resposta clara e o cadastro continua manual; URL base em variável validada em `config.ts` com padrão `https://viacep.com.br/ws`; sem credencial (o ViaCEP não usa). Integração nova ⇒ inventário de interfaces (AUD pilar 4).

## Backlog completo (48 itens; ID ⇒ sessão)
| Módulo | Itens | Sessões |
|---|---|---|
| Base (formulários) | A1 campo focado visível acima do teclado (intermitente; regressão da Onda 4 #49) · A2 sem barra de senha/cartão/endereço fora do login · A3 placeholder do tamanho do texto · A4 Enter fecha o teclado · A5 ícone do calendário abre o seletor · A6 parcelas redivididas sozinhas (100 ⇒ 50+50; 33,33+33,33+33,34; 96 ⇒ 48+48) · A7 buscador de peças único (catálogo padrão + lista, por categoria) · A8 rascunho continuar/descartar | S01–S05, S19, S23, S30 |
| Produtos | B1 passo 7 "Custos diferentes por variação" cabe · B2 placeholder gigante do custo · B3 markup "100%" (sem % no rótulo) · B4 cards de Abaixo do mínimo = card da venda · B5 QR antes do histórico · B6 "Ajuste de estoque" · B7 ações 4 colunas em 1 linha · B8 catálogo pelo buscador único | S14–S18, S03, S25 |
| Vendas | C1 abre em Catálogo · C2 desconto sem ícones redundantes · C3 emoji no lugar do "?" no WhatsApp · C4 itens separados no comprovante (formatação WhatsApp) · C5 buscador único · C6 parcelas automáticas | S10–S12, S24, S19 |
| Compras | D1 card "cadastre fornecedor" clicável · D2 passo 2 com todas as peças e cards padrão · D3 UX de carrinho igual à venda · D4 rascunho do pedido · D5 Confira e salve = lista editável (SKU, qtd, valor) · D6 WhatsApp ao fornecedor descritivo · D7 detalhe do pedido completo · D8 card do pedido · D9 card do fornecedor · D10 relatório mostra enviados com selo · D11 bug: editar data de pagamento · D12 parcelas automáticas · D13 ícone do calendário · D14 tocar no pedido do relatório abre o detalhe | S28–S35 |
| Financeiro | E1 "Pedido N · Fornecedor X" · E2 detalhe da parcela a pagar · E3 detalhe da parcela a receber · E4 vendas em Contas a receber | S20–S22 |
| Pessoas/Config | F1 horário comercial · F2 badge "bata o ponto" · F3 badge 15 min antes do fim | S26–S27 |
| Clientes | G1 "Editar" com ícone · G2 CPF, aniversário, endereço · G3 CEP com Buscar · G4 data de cadastro | S06–S09 |
| Verificar | H1 adicionar peça pelo catálogo após escolher a cor ("não deu certo… deu certo") | S13 |

## Contrato de toda sessão (subagente)
1. **Abrir em camadas:** este Contrato + Decisões + o bloco da sessão + `D:\apps\harness\aprendizado\licoes-ativas.md`. Declarar o gate (tipo, tier B, IDs de regra, critérios).
2. **Estado real:** `git -C <worktree> log -1 --oneline` = commit esperado no prompt, senão PARE. `git status` limpo (CRLF não conta).
3. **Módulo:** só os arquivos do módulo da sessão (lista no bloco). Importar de outro módulo pode; **editar** arquivo de outro módulo ⇒ PARE e relate.
4. **Regras duras:** migração/GRANT/RLS/schema **só nas sessões marcadas "banco"**; sem `git stash`/`checkout`/`reset`/`push`; código só com Write/Edit (nunca `node -e`/heredoc/sed/`python -c` para escrever arquivo — L-0002); não alterar teste existente fora da D-G12; não ler `.env`/`acervo/`/`transcricoes`; dependência nova só com versão conferida na doc oficial. **Se algo disso for inevitável: PARE e relate.**
5. **Test-first:** teste vermelho pelo motivo certo → código → verde. Critério mensurável = evidência de código que exercita o comportamento real (L-0017).
6. **Verificar:** `npm run verify` (raiz) verde antes do commit; mexeu em rota/contrato/`packages/shared` ⇒ suíte inteira da API + `npm run build:shared` (L-0026). UI ⇒ E2E/Playwright a 360×640 nos 2 temas: `scrollWidth ≤ clientWidth` e fim dos elementos contra o contêiner que recorta (L-0015); screenshot salvo na pasta indicada no prompt.
7. **Portas:** slot A = `e2e.sh` padrão (3004/15434/4174) e dev 54329/3000/5173; slot B = `PORTA_API=3005 PORTA_PG=15435 PORTA_WEB=4175 bash scripts/e2e.sh`, sem dev server fixo (use o E2E para screenshot). Ao parar qualquer servidor, liberar a porta de verdade (L-0012). E2E cria os próprios dados com nome único (L-0025).
8. **Fechar:** 1 commit Conventional por sessão (corpo cita sessão, itens e decisões) + relatório (arquivos, testes novos, evidência colada, o que não foi verificado, dúvidas). Não dar push, não abrir PR, não escrever no diário.

## Fechamento de onda (orquestrador)
Revisar o diff inteiro (L-0024) → `npm run verify` → `bash scripts/e2e.sh` (L-0025) → CHANGELOG → push + PR (template) → CI verde → merge → Estado de retomada → lições (MC).

## Ondas e sessões

### Onda 1A — Base de formulários · `feat/geral-base-formularios` · slot A
Módulo: `apps/web/src/componentes/**`, `apps/web/src/tema/**`, `apps/web/src/lib/**`, `apps/web/src/main.tsx`, `apps/web/src/App.tsx`, testes transversais (`apps/web/src/*.test.ts`, `apps/web/e2e/`).

#### S01 — Campo focado sempre visível acima do teclado (A1)
Escopo: comportamento global (um ponto só, ex.: listener de `focusin` + `visualViewport` resize) que rola o campo focado para dentro da área visível quando o teclado abre, em qualquer tela; conferir o que a Onda 4 (#49) fez e por que falha "nem sempre" (ex.: só roda no 1º foco, ou antes de o teclado terminar de abrir).
Pronto quando: E2E a 360×640: focar o último campo de um formulário longo, simular o teclado reduzindo a viewport visual para 360×340 e conferir que o campo fica inteiro dentro da área visível; repetir com um 2º campo (prova o "não é sempre").

#### S02 — Sem barra de senhas/cartões/endereços fora do login (A2)
Escopo: hoje todo campo já tem `autoComplete="off"` (teste `teclado-campos.test.ts`), mas o Chrome do Android ignora `off` em vários casos e mostra a barra de preenchimento. Pesquisar na documentação oficial (Chrome/MDN/HTML spec) o meio suportado de desligar a sugestão por campo fora do login (Entrar/PIN mantêm `username`/`current-password`) e aplicar num ponto só (tema/defaultProps ou wrapper), sem quebrar o teste existente.
Pronto quando: teste transversal reprova campo fora do login sem a marcação escolhida; Entrar mantém os seus; relatório cita a fonte oficial e diz claramente o que só dá para confirmar no celular do Pedro.

#### S03 — Placeholder do tamanho do texto (A3, B2)
Escopo: regra global de fonte do placeholder igual à do texto digitado do próprio campo (inclusive o "Usa o geral 20" do passo 7 do Novo produto e os campos de dinheiro).
Pronto quando: E2E mede `getComputedStyle(input, '::placeholder').fontSize` = `fontSize` do input em ≥ 3 telas (Novo produto passo 7, Fechamento da venda, Novo cliente); screenshot.

#### S04 — Enter do teclado fecha o teclado (A4)
Escopo: em campo de uma linha, a tecla de ação (Enter) tira o foco (fecha o teclado) depois do comportamento atual (não quebrar envio de formulário/Continuar onde já existe); `enterKeyHint` coerente.
Pronto quando: E2E: no desconto da venda, digitar 10 + Enter ⇒ `document.activeElement` não é mais o campo e o valor ficou; textarea não muda.

#### S05 — Ícone do calendário abre o seletor (A5, D13)
Escopo: `componentes/CampoData.tsx`: tocar no ícone à direita abre o mesmo seletor do corpo do campo.
Pronto quando: E2E/teste de UI: clique no ícone abre o calendário; escolher a data grava o valor.

### Onda 1B — Clientes · `feat/geral-clientes-dados` · slot B
Módulo: `apps/web/src/telas/clientes/**`, `apps/api/src/clientes/**`, `packages/shared/src/clientes*`, migração nova, `apps/api/src/app.ts`/`config.ts` só para registrar a rota de CEP, `docs/adr/`, inventário de interfaces.

#### S06 — "Editar" com ícone e data de cadastro (G1, G4)
Escopo: "Corrigir nome ou celular" ⇒ botão **Editar** com ícone (`@tabler/icons-react`, conferir nome no pacote instalado); a ficha mostra "Cliente desde dd/mm/aaaa" (`criado_em` já existe; expor no contrato se ainda não sai).
Pronto quando: E2E: ficha mostra Editar e a data de cadastro do cliente criado no teste.

#### S07 — banco — CPF, aniversário e endereço (G2)
Escopo: ADR 021 (dados extras do cliente: contexto LGPD/finalidade, decisão D-G2/D-G6, alternativas descartadas: CPF cifrado na aplicação; endereço em JSON). Migração expand: `clientes.cpf text NULL CHECK (só 11 dígitos)`, `nascimento date NULL` (não futura), endereço `cep`, `logradouro`, `numero`, `complemento`, `bairro`, `cidade`, `uf` (todos NULL, tamanhos limitados) + GRANT de coluna como as anteriores; **anonimizar limpa todos os campos novos** (conferir a função/rota de anonimização e o CHECK existente — L-0020). Contrato no shared (CPF com dígito verificador; máscara só na UI); API cria/edita/lê; lista devolve CPF mascarado (`***.456.789-**`), ficha completo. OpenAPI regerado.
Pronto quando: integração: criar só com nome+celular; editar com todos os campos; CPF inválido 400; nascimento futuro 400; anonimizar zera os novos campos; lista mascara; isolamento entre 2 empresas; down migration testada.

#### S08 — banco não · CEP pelo ViaCEP (G3, D-G13)
Escopo: `GET /cep/{cep}` (sessão válida, Dono e Vendedor): valida 8 dígitos, chama `${VIACEP_URL}/{cep}/json/` com timeout ~3 s (AbortController), mapeia `logradouro, bairro, localidade→cidade, uf` (conferir o formato e a resposta `{"erro": true}` na documentação oficial do ViaCEP); 404 para CEP inexistente, 503 com mensagem clara se o ViaCEP falhar/demorar; log estruturado sem PII; métrica pela rota template. `fetch` injetável para teste (sem rede no CI). Atualizar `.env.example` (nome só), `config.ts`, inventário de interfaces (`docs/` do app ou `harness/templates/auditoria/` conforme o app já usa).
Pronto quando: testes com ViaCEP simulado: sucesso, CEP inexistente, timeout, CEP malformado 400, sem sessão 401; OpenAPI e `openapi.test.ts` verdes.

#### S09 — Formulário com mais dados e Buscar CEP (G2, G3, D-G6)
Escopo: Editar mostra nome, celular, CPF (máscara), aniversário (`CampoData`), CEP + **Buscar** (preenche logradouro, bairro, cidade, UF; número e complemento digitados; falha ⇒ mensagem e preenchimento manual). Novo cliente: nome + celular e **"Mais dados (opcional)" recolhido** com os mesmos campos.
Pronto quando: E2E (rota `/cep` interceptada pelo Playwright): Novo cliente salva só com nome+celular; abrir "Mais dados", buscar CEP preenche o endereço, salvar e ver na ficha; editar CPF inválido mostra erro; 360 px nos 2 temas; screenshot.

### Onda 2A — Vendas · `feat/geral-vendas` · slot A (depois da Onda 1A)
Módulo: `apps/web/src/telas/vendas/**`, `packages/shared/src/vendas*`.

#### S10 — Nova venda abre em Catálogo (C1)
Pronto quando: E2E: abrir Nova venda mostra o Catálogo; um toque leva à Lista; o limite de toques do fluxo de venda (RNF, `E2E_CANARIO`) continua passando.
#### S11 — Desconto sem ícones redundantes (C2)
Escopo: a escolha %/R$ do desconto sem repetir símbolo+ícone (ex.: controle segmentado só com "%" e "R$", ou ícones que não dupliquem o texto); acessível (rótulo).
Pronto quando: teste de UI confere a nova escolha; desconto 10% e R$ 10 continuam calculando (testes existentes de cálculo intactos); screenshot 360 px.
#### S12 — Comprovante no WhatsApp: emoji e separação (C3, C4)
Escopo: `textoDoComprovante`: trocar o símbolo que chega como "?" por emoji Unicode padrão (conferir que o link `wa.me` codifica UTF-8 corretamente — o "?" pode ser codificação, não o símbolo); estudar a formatação oficial do WhatsApp (negrito `*`, itálico `_`, monoespaçado, listas, citação) e separar cada item (nome em negrito, linha "cor · tamanho · qtd × preço", subtotal, linha em branco entre itens).
Pronto quando: testes do texto com 3 itens (inclui um nome longo como "Calcinha Renda Plus") ⇒ cada item em bloco próprio; teste do link decodifica o emoji igual ao original.
#### S13 — Verificar: peça pelo catálogo depois da cor (H1)
Escopo: reproduzir Catálogo › produto novo › escolher cor › adicionar. Se falhar, corrigir com teste; se funcionar, E2E que trava o fluxo.
Pronto quando: E2E do fluxo verde e relatório diz se havia bug.

### Onda 2B — Produtos · `feat/geral-produtos` · slot B (depois da Onda 1B)
Módulo: `apps/web/src/telas/produtos/**`, seção de estoque do `Inicio.tsx`.
#### S14 — Passo 7 cabe na tela (B1)
Pronto quando: E2E a 360×640 nos 2 temas: textos de "Custos diferentes por variação" sem rolagem horizontal nem corte; screenshot.
#### S15 — Markup "100%" (B3)
Pronto quando: rótulo sem "%"; campo com sufixo "%" visível ao lado do número; teste de UI.
#### S16 — Abaixo do mínimo com o card da venda (B4)
Escopo: reaproveitar por importação o card da Nova venda (`vendas/CartaoPecaVenda.tsx`, sem editá-lo) ou o mesmo componente base; mesma informação (cor, tamanho, estoque/mínimo).
Pronto quando: E2E com SKU abaixo do mínimo mostra o card no padrão; 360 px.
#### S17 — Detalhe: Ajuste de estoque antes, QR antes do histórico (B5, B6, D-G4)
Pronto quando: E2E confere a ordem ações › Ajuste de estoque › variações › QR › Histórico (último) e o texto "Ajuste de estoque" (nenhum "Mexer no estoque" no app — teste de busca no código).
#### S18 — Ações de Produtos em 4 colunas numa linha (B7)
Pronto quando: E2E a 360 px: os 4 botões com o mesmo `top` e a mesma largura da grade de Vendas; nada cortado (L-0015).

### Onda 3A — Parcelas automáticas · `feat/geral-parcelas` · slot A
#### S19 — Divisão automática no shared + Vendas (A6, C6)
Escopo: função única em `packages/shared` (`dividirEmParcelas(totalCentavos, n)`: partes iguais, resto de centavos na **última**) usada ao acrescentar/remover parcela na venda (`pagamento-divisao.ts`). Compras usa na S35.
Pronto quando: testes: 10000/1, 10000/2, 10000/3 ⇒ 3333, 3333, 3334; 9600/2 ⇒ 4800×2; soma = total para n de 1 a 12 com totais ímpares; E2E da venda em 3 parcelas.

### Onda 3B — Financeiro · `feat/geral-financeiro` · slot B
Módulo: `apps/web/src/telas/financeiro/**`, `apps/api/src/financeiro/**`, `packages/shared/src/financeiro*`.
#### S20 — "Pedido N · Fornecedor X" em Contas a pagar (E1)
Pronto quando: integração: parcela de compra devolve número do pedido e nome do fornecedor; UI mostra; despesa manual inalterada.
#### S21 — Detalhe da parcela (E2, E3)
Escopo: tocar numa parcela a pagar de compra abre o detalhe do pedido (fornecedor, itens com cor/tamanho/qtd/valor, condições: parcelas, vencimentos, forma); a receber de venda abre o detalhe da venda; manual mostra a própria conta.
Pronto quando: E2E nos 2 lados; Vendedor não acessa (Financeiro é do Dono).
#### S22 — Vendas em Contas a receber (E4, D-G9)
Escopo: Contas a receber passa a listar as entradas de venda: à vista com selo **Recebida**, a prazo em aberto; manuais continuam; total "a receber" soma só as abertas.
Pronto quando: integração + E2E: venda à vista aparece como Recebida; total a receber não muda por ela.

### Onda 4A — Buscador de peças único · `feat/geral-buscador` · slot A
#### S23 — Componente `BuscadorPecas` (A7)
Escopo: extrair do fluxo da Nova venda (`WizardCatalogo` + lista + busca + paginação "todas as páginas") um componente em `componentes/` com Catálogo (padrão) e Lista, navegação por categoria → produto → variação, card padrão, `onEscolher(sku)` e `modo` (venda/compra/consulta). Sem mudar o comportamento da venda.
Pronto quando: testes de UI do componente; E2E da venda inalterado (verde).
#### S24 — Vendas usa o buscador (C5) · #### S25 — Produtos usa o buscador no Catálogo (B8)
Pronto quando: E2E de cada tela verde, mesmos cards e mesma navegação.

### Onda 4B — Pessoas e Configurações · `feat/geral-expediente` · slot B
#### S26 — banco — Horário comercial (F1, D-G7)
Escopo: ADR 022; horário por dia da semana na empresa (tabela ou coluna JSON validada; RLS/GRANT como as demais), padrão seg–sáb 9h–17h; Configurações › Empresa edita.
Pronto quando: integração (ler/gravar, Vendedor não grava, isolamento, validação abre < fecha); E2E edita um dia.
#### S27 — Badge de ponto no ícone de Pessoas (F2, F3, D-G8)
Escopo: função pura no shared (horário do dia + pontos de hoje + agora ⇒ `nenhum | bater_entrada | marcar_saida`); badge no ícone de Pessoas da navegação e texto explicando na tela de Pessoas.
Pronto quando: testes da função (dentro/fora do expediente, domingo fechado, fecha 16h ⇒ 15h45, fecha 17h ⇒ 16h45, já saiu ⇒ nada); E2E com relógio congelado mostra o badge.

### Onda 5A — Compras: novo pedido · `feat/geral-compras-pedido` · slot A
Módulo: `telas/compras/NovoPedido.tsx`, `pedido-passos.ts`, `Fornecedores.tsx` (só o atalho), `packages/shared/src/compras*`.
#### S28 — Card "cadastre um fornecedor" clicável (D1)
Pronto quando: E2E: sem fornecedor, tocar no card abre o cadastro e volta ao pedido com ele escolhido.
#### S29 — Peças pelo buscador único + carrinho igual à venda (D2, D3)
Pronto quando: E2E: todas as peças alcançáveis (> 6), cards padrão, barra de carrinho com totais atualizando ao escolher.
#### S30 — Rascunho do pedido (D4, A8)
Escopo: mesmo mecanismo do rascunho do Novo produto (generalizar em `lib/` se fizer sentido, sem mudar o do produto).
Pronto quando: E2E: preencher, sair, voltar ⇒ "Continuar/Descartar"; salvar apaga o rascunho.
#### S31 — Confira e salve = lista editável (D5, D-G10)
Pronto quando: E2E: trocar a variação (SKU) de um item, mudar quantidade e valor; totais recalculam; pedido salvo com os novos valores (integração).

### Onda 5B — Compras: pós-pedido · `feat/geral-compras-pos` · slot B
Módulo: `telas/compras/Pedidos.tsx`, `ReceberPedido.tsx`, `receber-parcelas.ts`, `RelatorioCompras.tsx`, `Fornecedores.tsx` (card), `apps/api/src/compras/**`, `textoDoPedido` no shared.
#### S32 — WhatsApp ao fornecedor descritivo (D6)
Pronto quando: teste do texto: nº do pedido, loja, cada item com produto, cor, tamanho, qtd, valor unitário e subtotal, total; mesmo padrão visual do comprovante (S12).
#### S33 — Detalhe do pedido e cards (D7, D8, D9)
Pronto quando: E2E: detalhe com itens completos, subtotal e total; card do pedido com nº, fornecedor, total, nº de itens e selo de status; card de fornecedor no mesmo estilo; 360 px.
#### S34 — Relatório com enviados e detalhe (D10, D14, D-G5)
Pronto quando: E2E: pedido enviado aparece com selo "A receber", recebido com "Recebido"; tocar abre o detalhe (S33).
#### S35 — Receber pedido: data, parcelas e calendário (D11, D12, D13)
Escopo: reproduzir o bug de editar a data de pagamento (teste vermelho primeiro); usar `dividirEmParcelas` (S19) ao acrescentar parcela.
Pronto quando: E2E: editar a data grava; 96 em 2 ⇒ 48+48; ícone do calendário abre (S05).

## Ordem e paralelismo
Onda 1A ∥ 1B → PRs → Onda 2A ∥ 2B → PRs → **v1.11.0 + deploy** → 3A ∥ 3B → 4A ∥ 4B → 5A ∥ 5B (5B depois de 3A por causa da função de parcelas) → **v1.12.0 + deploy** (Approve pelo orquestrador, D-G1) → `/health` → diário, lições. Serial dentro da onda. Worktree manual por onda (`git worktree add -b <branch> D:\apps\_wt-geral-<a|b> <commit>`; L-0031).

## Modelo do prompt do subagente
```text
Sessão Snn — <título> (plano "Aprimoramentos gerais 01/12").
Worktree: <abs> · slot <A|B> · commit esperado no topo: <sha> (se não for, PARE).
Plano: D:\apps\_wt-geral-plano\docs\planos\aprimoramentos-geral-2026-12-01\plano.md (até o merge do plano; depois, o da worktree).
Leia SÓ: Decisões, Contrato, o bloco da onda e "#### Snn".
Regras duras do Contrato valem integralmente. Se inevitável: PARE e relate.
Screenshots: D:\apps\_scratch\aprimoramento-geral\shots\Snn\
Ao terminar: 1 commit + relatório (arquivos, testes, evidência, não verificado, dúvidas). Não escreva no diário.
```

## Decisões tomadas na execução (orquestrador, sob D-G1)
- **D-G14** (B3): `novo-produto.e2e.ts` troca só o localizador `Markup (%)` → `Markup` exato.
- **D-G15** (A2): fora do login todo campo recebe `autocomplete` com token não reconhecido (`lib/sem-sugestao.ts`), inclusive Empresa e "Sua senha" — "preenchimento só no login". Custo aceito: MDN/WCAG 1.3.5 desaconselham token inventado; eficácia na barra do Gboard só o celular confirma.
- **D-G16** (B4): o card da venda ganhou preço opcional (S16a, Vendas) para Abaixo do mínimo reaproveitá-lo; descartados preço no contrato do alerta e componente novo em `componentes/`.
- **D-G17**: sessão que cria rota pode **acrescentar** a rota à lista do guarda `openapi.test.ts`.
- **D-G18**: testes de migração que descem `down N` contando migrações posteriores ganham +1 a cada migração nova (só a contagem).
- **D-G19** (A6/C6): acrescentar/remover forma de pagamento redivide o total igualmente entre **todas** as linhas; edição manual vale até a próxima inclusão/remoção.
- S10: a visão Lista/Catálogo da Nova venda não é lembrada por usuário (era e continua estado da tela).
- S13 achou e a **S13b** corrigiu: a API não devolvia `sku.eixos` (3º eixo, ex.: Modelagem, entrava sempre o 1º valor).
- S26: Horário comercial ficou como item próprio de Configurações (o assistente da Empresa tem 4 passos fixados por testes).

- S25: Produtos abre no Catálogo e segue a Nova venda (alternância, assistente, card). S24 achou e corrigiu contraste 2,27:1 da alternância da venda no escuro.
- S29–S31: o pedido de compra reaproveita por importação o card, a barra e a navegação da venda; o catálogo do pedido mostra peças sem estoque (compra repõe). Trocar a variação para uma que já está no pedido soma na linha existente.
- Estabilidade (SE1–SE4): VN-A4 media com 2 relógios; `busca-paginacao` não esperava o debounce (Produtos) e digitava na tela anterior (Etiquetas); canário do Início lia a ordem antes da ordem salva chegar. Em todos, o defeito era do teste e nada do que o teste verifica foi afrouxado.

### Estado de retomada — 2026-12-02 (sobrescrever a cada sessão)
- **v1.11.0 (em produção):** #64–#72. **v1.12.0:** Produtos no padrão da venda (#73), Compras pós-pedido S32–S35 (#74), contraste da venda (#75), Clientes S06 (#76), estabilidade de E2E (#77, #78, SE4), Compras novo pedido S28–S31 (#79), rótulo da barra do pedido (SV1).
- **v1.12.1:** rótulo da barra do pedido (#82) e teste de Etiquetas (#80).
- **v1.13.0:** Clientes G2/G3 (#85: S07 commitada com autorização do Pedro em 02/12; migração renomeada para `20261202150000` porque a `…130000` já estava em produção; S08 ViaCEP; S09 tela) e padronização pedida pelo Pedro em 02/12 (#84: barra **Catálogo | Lista | Filtros(ícone)** na venda e em Produtos, filtros na venda, selo "!" em Pessoas).
- **Todos os 48 itens do áudio entregues.** Pendências do Pedro: texto do aviso de finalidade (LGPD) de Clientes; conferir no celular o teclado (A1/A2/A4), o emoji do WhatsApp e o "!" do selo; decisões menores no relatório final da sessão.
