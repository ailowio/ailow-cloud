# Changelog

Formato [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/); versionamento [SemVer](https://semver.org/lang/pt-BR/). A primeira versão publicada foi a `v1.0.0` (S14).

## [1.14.0] - 2026-12-09

Leitor de QR no iPhone. Sem migração; OpenAPI sem mudança. ADR 023. Dependência nova: `barcode-detector` 3.2.5 (+ `zxing-wasm` 3.1.8).

### Vendas
- **Escanear funciona no iPhone:** sem leitor nativo (Safari), o app usa o ZXing em WebAssembly, baixado do próprio Ailow na 1ª vez e guardado no aparelho. Android continua com o leitor nativo.
- Tela do leitor mostra "Preparando a câmera…" e avisa quando o leitor não carrega (sem internet na 1ª vez), oferecendo Buscar.

### Qualidade
- E2E também no WebKit (motor do Safari) para nova venda, receber compra, ponto, cancelar venda e o leitor de QR.

## [1.13.0] - 2026-12-02

Fecho da nota de voz de 01/12 e pedidos de 02/12. **1 migração** (só acréscimo, expand): `20261202150000_clientes-dados-extras`. OpenAPI MINOR (compatível): `GET /cep/{cep}` e campos opcionais do cliente. ADR 021. Interface nova: ViaCEP (só o CEP sai do sistema).

### Clientes
- **Mais dados (opcional)** no Novo cliente (recolhido; continuam obrigatórios só nome e celular) e no Editar: **CPF** (com máscara e conferência dos dígitos), **aniversário** e **endereço pelo CEP** (Buscar preenche rua, bairro, cidade e UF; número e complemento à mão; se o CEP não for achado ou o serviço estiver fora, dá para preencher à mão).
- Ficha mostra CPF, aniversário e endereço; na lista o CPF aparece mascarado.
- Aviso de finalidade cita os novos usos (nota fiscal e campanhas).

### Busca de peças padronizada
- Nova venda e Produtos com a mesma barra: **Catálogo | Lista** (Catálogo primeiro, ocupando o espaço) e **Filtros só com o ícone**. A Nova venda ganhou os filtros de categoria e cor.
- No pedido de compra, Catálogo também vem antes de Lista.

### Pessoas
- O selo do ícone de Pessoas mostra **"!"** no lugar do número.

## [1.12.1] - 2026-12-02

Correções pequenas da nota de voz de 01/12. Sem migração nem OpenAPI novo.

### Corrigido
- No Novo pedido de compra, a barra do carrinho é anunciada ao leitor de tela como **"Carrinho do pedido"** (antes dizia "Carrinho da venda").

### Testes
- `busca-paginacao`: em Etiquetas o teste digitava ainda na tela anterior; agora espera a própria tela antes de buscar (o app não mudou).

## [1.12.0] - 2026-12-02

Segunda leva da nota de voz de 01/12 (plano `docs/planos/aprimoramentos-geral-2026-12-01/`): Compras com a experiência da venda e o mesmo buscador de peças no app inteiro. Sem migração. OpenAPI MINOR (compatível): campos opcionais `itens_linhas`/`itens_pecas` em `GET /compras`, `a_receber` e `pedidos_lista` em `GET /compras/relatorio`.

### Compras — novo pedido
- Sem fornecedor, o card **Cadastrar fornecedor** é um botão: cadastra e volta ao pedido com ele escolhido.
- Peças do pedido com o **Catálogo (padrão) e a Lista da Nova venda**, o mesmo card (com o custo), todas as peças alcançáveis (antes só 6), inclusive as sem estoque.
- **Carrinho do pedido** com barra de itens e total e resumo com quantidade, como na venda.
- **Rascunho** no aparelho: sair e voltar oferece "Continuar de onde parou" ou "Começar de novo".
- **Confira e salve editável:** trocar a variação (cor/tamanho) do item, quantidade e custo, com subtotal e total ao vivo.

### Compras — depois do pedido
- Mensagem ao fornecedor no WhatsApp **descritiva**: produto, cor, tamanho, referência, quantidade, valor e total, no mesmo formato do comprovante.
- **Ficha do pedido** com os itens completos; cards de pedido (nº, fornecedor, itens/peças, total, status) e de fornecedor no novo estilo.
- Relatório de compras mostra também os pedidos **enviados** (selo "A receber") e tocar abre a ficha.
- Receber pedido: acrescentar ou remover parcela **divide o total sozinho** (R$ 96 em 2 = 48 + 48).

### Produtos, Vendas e Clientes
- Produtos abre no **Catálogo** e segue a Nova venda (mesma alternância, mesmo assistente por categoria, mesmo card na Lista).
- Alternância Lista | Catálogo da Nova venda com **contraste AA** no tema escuro.
- Clientes: **Editar** com ícone e **"Cliente desde"** na ficha.

### Testes
- E2E estáveis: `busca-paginacao` (debounce da busca e tela anterior ainda na tela), canário de arrastar do Início (ordem salva carregada depois), specs de Compras e Pessoas sem depender de posição.

## [1.11.0] - 2026-12-02

Aprimoramentos gerais da nota de voz de 01/12 (noite), módulo a módulo (plano `docs/planos/aprimoramentos-geral-2026-12-01/`). **1 migração** (só acréscimo, expand): `20261202130000_horario-comercial`. OpenAPI MINOR (compatível): `GET /financeiro/lancamentos/{id}/origem`, `GET`/`PUT /empresa/horario-comercial`, parâmetros `situacao` e `data` em `/financeiro/contas-a-receber`, campos opcionais novos. ADR 022.

### Formulários e teclado (app inteiro)
- O campo tocado fica **sempre visível acima do teclado**, inclusive ao tocar de novo num campo já focado (antes, "nem sempre").
- **Sem barra de senhas, cartões e endereços** do teclado fora do login (Entrar continua sugerindo usuário e senha).
- Placeholder nunca maior que o texto digitado (os campos de dinheiro tinham placeholder enorme).
- A tecla de ação do teclado (**Enter**) fecha o teclado nos campos de uma linha.
- Tocar no **ícone do calendário** abre o seletor de data.

### Produtos
- Passo "Custos diferentes por variação" **cabe na tela** de 360 px.
- Markup mostrado como **100 %** (o "%" ao lado do número, fora do rótulo).
- Folha da variação: **Ajuste de estoque** logo depois do saldo; **QR code** antes do **Histórico**, que é o último; "Mexer no estoque" virou "Ajuste de estoque".
- As 4 ações de Produtos **numa linha**, do tamanho das de Vendas; botões do custo da variação inteiros.
- **Abaixo do mínimo** com o **mesmo card da Nova venda** (tamanho, cor, mínimo e selo de estoque).
- **Corrigido:** produto com 3º eixo (ex.: Modelagem Slim/Plus) entrava sempre com a 1ª modelagem ao vender pelo Catálogo — a API não devolvia os eixos de cada variação. Agora o Catálogo pergunta a modelagem e o carrinho a mostra.

### Vendas
- A Nova venda **abre no Catálogo**; a Lista fica a um toque.
- Desconto: botões **Nenhum · % · R$** sem ícones repetidos; o campo mostra "%" ou "R$".
- Comprovante no WhatsApp: o "?" no título era um emoji recente que aparelhos antigos não mostram (📋 no lugar); **cada item em bloco próprio** (nome em negrito; cor · tamanho · qtd × preço; subtotal) e total em negrito.
- **Parcelas automáticas:** ao acrescentar ou remover uma forma de pagamento, o total é dividido igualmente (R$ 100 em 3 = 33,33 + 33,33 + 33,34).

### Financeiro
- Contas a pagar mostram **"Pedido N · Fornecedor X"** e a parcela (1/2).
- Tocar numa conta abre o **detalhe da origem**: pedido de compra (fornecedor, itens com cor/tamanho/qtd/valor, todas as parcelas), venda (cliente, itens, pagamentos) ou conta manual.
- Contas a receber: **A receber | Recebidas**; as **vendas** aparecem em Recebidas (à vista já recebidas), por mês.

### Pessoas e Configurações
- **Horário comercial** da empresa (Configurações › Horário comercial), padrão segunda a sábado, 9h às 17h.
- **Aviso no ícone de Pessoas**: no expediente sem entrada batida ("bata seu ponto") e a partir de 15 min antes do fim do expediente do dia sem saída ("lembre de marcar a saída").

### Testes
- E2E `venda-aviso-estoque` (VN-A4) media a duração do toast somando dois relógios e reprovava no Windows; agora mede num relógio só (limites iguais).

## [1.10.0] - 2026-12-01

Aprimoramentos de Produtos e de Vendas das notas de voz de 01/12. **3 migrações** (só acréscimos, expand): `20261201120000_produtos-modelagem-custo-sku`, `20261201130000_medidas-tamanho`, `20261201140000_valores-eixo-codigo`. OpenAPI MINOR (compatível). ADR 020.

### Produtos — Detalhe e estoque (Onda 1)
- **Corrigido:** "Chegou mercadoria" e "Ajustar estoque" no detalhe do produto pareciam não funcionar com muitas variações (o aviso "toque na variação" ficava fora da tela). Agora abrem o seletor **Qual variação?**, com busca por tamanho/cor quando há mais de 8; com 1 variação abrem direto.
- Ações do produto (Editar, Chegou, Ajustar, Arquivar) no **topo** do detalhe.
- Folha de estoque: **Chegou · Ajustar + · Tirar −** numa linha só, com ícones.
- **Lista | Catálogo** com o selecionado na cor de ação e ícones.

### Produtos — Início, filtros e Gerenciar (Onda 3)
- Início: "abaixo do mínimo" **recolhido** numa linha ("N itens abaixo do mínimo"); expandido com visual mais limpo; **Ver produtos** abre Produtos já na aba Abaixo do mínimo.
- Filtros de Categoria e Cor em listas do próprio app (bolinha de cor), no lugar da lista nativa do celular.
- 4º botão **Gerenciar produtos** (Categorias, Tamanhos, Cores, Eixos, Medidas), também em Configurações › Categorias, com textos que explicam eixo (ex.: Taça A/B/C/D) e ficha (renda, bojo).
- Catálogo de Produtos navega por **categorias**, como na Nova venda.

### Produtos — Novo produto (Ondas 4 e 5)
- **Tamanho único** é exclusivo: marcar desmarca letras e numerações, e vice-versa.
- Markup sugerido **100%** quando a empresa não configurou outro.
- Passo "**Estoque inicial e mínimo**" explica as colunas; **rascunho salvo no aparelho** a cada mudança ("Continuar de onde parou").
- Categoria sem ficha: **Acrescentar características** (renda, bojo…) no passo Nome.
- **Modelagem (Slim/Plus) vira eixo da categoria** (D-P1): o assistente não pergunta mais "porte"; Slim/Plus aparece só nas categorias com o eixo Modelagem ligado e gera variações. Botão "Criar eixo Modelagem (Slim, Plus)" na aba Eixos. Valor de eixo ganha **código curto** na etiqueta (Slim = SLI). Produtos antigos mantêm o porte.
- **Custo por variação** (D-P2): custo geral + "Custos diferentes por variação"; editar/voltar ao custo geral na folha da variação. O Vendedor não vê custo.
- **Tabela de medidas** (D-P3): botão no detalhe do produto (Dono e Vendedor) e aba Medidas em Gerenciar produtos.

### Corrigido (infra e testes)
- Dependências: `cross-spawn` 7.1.2 e `apk upgrade` na imagem da API (CVEs publicados em 01/12).
- `scripts/e2e.sh`: nome do banco efêmero inclui a porta (rodar em paralelo); `scripts/dev-parar.mjs` voltou a rodar (aspa faltando no import).
- Paginação de Produtos volta a grudar no fim da tela; `busca-paginacao` estável (media durante o recarregamento da busca).

### Vendas — Nova venda (nota de voz 01/12, Onda A)
Sem migração nem OpenAPI novo.
- Teclado do PIN no padrão do Ailow Pulse: teclas de 64 px com espaço de 10 px, dígito maior, linha de aviso reservada e teclado físico (dígitos e Backspace).
- Card da peça sem o SKU: mostra **Tamanho: M** e **Cor: Preto** (e os demais eixos) com rótulo; o código continua na busca e no leitor de tela.
- Ações da Nova venda numa linha só (Escanear · Novo produto · Gerenciar · Finalizar) e alternância **Lista | Catálogo** acima da busca; o catálogo abre embutido na página.
- Catálogo da venda carrega **todas** as páginas de produtos (antes só as 200 primeiras: loja maior perdia categorias e peças no catálogo).
- Sem estoque suficiente: aviso em toast vermelho de 5 s no topo (antes ficava no fim da lista, fora da vista).
- Carrinho mostra **Tamanho: M · Cor: Vermelho** em cada item, inclusive no carrinho do "Refazer venda".
- Seed Marcant (`seed-marcant-via-api.mjs --com-produtos`): nomes sem o sufixo "(est.)", que aparecia na venda e no WhatsApp; rodar de novo não duplica quem já tem o nome antigo. Os 6 produtos já semeados em produção mantêm o nome até serem renomeados (dado de produção: decisão do Pedro).

### Vendas — Fechamento (nota de voz 01/12, Onda B)
Sem migração nem OpenAPI novo.
- Celular do cliente com máscara ao digitar, `(11) 91234-5678` (colar com +55, apagar no meio e cursor no lugar certo); a API continua recebendo só dígitos.
- Desconto em uma linha: **Nenhum · % · R$**, com ícones.
- Pagamento em seções (Cliente, Desconto, Pagamento): por padrão **uma forma leva o total** (Dinheiro, Pix, Débito, Crédito, com ícones); **Adicionar outra forma** divide em linhas forma + valor, com "Falta"/"Passou" e Finalizar só quando a soma fecha. Cada forma continua gerando 1 lançamento no Financeiro.
- Prova de integração: refazer a venda (cancelar + venda nova) deixa o saldo do dia igual só à venda nova; a cancelada fica com entrada + estorno.

### Vendas — Pós-venda (nota de voz 01/12, Onda C)
Sem migração nem OpenAPI novo.
- Comprovante do WhatsApp formatado: título, nº e data (no fuso de São Paulo), um item por linha com **Tamanho · Cor**, desconto, *Total*, formas de pagamento e agradecimento.
- Detalhe da venda (Gerenciar): **Enviar no WhatsApp** usa o celular atual do cliente (corrigiu o cadastro, reenvia) e **Imprimir**; ícones em todas as ações do detalhe e do comprovante.
- Imprimir pergunta o papel: **A4 (folha inteira)** ou **Térmica 80 mm**; no papel sai só a folha do comprovante (loja para o Dono, itens com tamanho/cor, total, formas), sem botões nem moldura.

### Limite conhecido
- Impressora térmica real não foi testada: a altura da folha de 80 mm é estimada antes de imprimir; validar no aparelho.

## [1.9.0] - 2026-11-24

Financeiro visível nos assistentes (nota de voz 23/11, Onda 5 / F01+F02). Sem migração nem OpenAPI novo.

### Adicionado
- Fechamento e comprovante da venda mostram **Entra no financeiro hoje: R$ X (forma)**; toast de sucesso aponta para o Financeiro.
- Receber pedido: **N parcelas** (valor + vencimento distintos; soma = total via `parcelasFecham`), resumo **Gera N contas a pagar**; toast aponta para o Financeiro.
- Provas de integração F01 (venda→entradas; compra→contas a pagar) e E2E F02 (3 parcelas, soma divergente, extrato do dia).

## [1.8.1] - 2026-11-24

Teclado do celular nos formulários (nota de voz 23/11, Onda 4 / T01). Sem mudança de OpenAPI nem migração.

### Corrigido
- Com o teclado aberto no Chrome do Android a tela encolhe junto (`interactive-widget=resizes-content` no viewport): o rodapé Voltar/Continuar dos assistentes fica à vista em vez de ficar atrás do teclado.
- Fechamento da venda: **Finalizar** gruda no fim da área que rola enquanto o lugar dele está mais abaixo (some atrás do teclado antes).
- Todos os campos de digitação dizem ao navegador se pode sugerir dado salvo: `off` nos dados de clientes, fornecedores, produtos, valores e buscas; `organization`/`street-address`/`tel` só nos dados da própria empresa; e-mail e senha mantêm `username`/`current-password`. PIN sem `one-time-code` (o teclado não oferece código de SMS).
- "Valor da parcela" (receber pedido) abre o teclado numérico com vírgula.

### Limite conhecido
- A barra de sugestões do Gboard/Chrome (cartão, endereço) é do navegador e pode não sumir 100% mesmo com `autocomplete="off"`; validar no celular.

## [1.8.0] - 2026-11-24

Produtos: catálogo, filtros e conversor do catálogo de teste (nota de voz 23/11, Onda 3). Sem migração. OpenAPI: 2 parâmetros opcionais novos em `GET /produtos` (aditivo; `info.version` segue 0.16.0).

### Adicionado
- `GET /produtos` aceita `categoria_id` e `cor` (cor exata, sem acento/maiúsculas — D-A7), combináveis com `q` e o cursor `depois`.
- Produtos: alternância **Lista | Catálogo** (preferência local) e **Filtros** (categoria e cor) com chips e "Limpar filtros"; no catálogo, tocar abre o detalhe.
- `apps/api/scripts/converter-marcant-csv.ts` (só local/dev): converte os CSV do catálogo de teste para o formato do `seed-marcant-via-api.mjs` (preço em centavos, cor sem "(simulado)", "A DEFINIR" vazio) e relata linhas do arquivo, importadas e rejeitadas com motivo. Não envia nada à API; `--cor-padrao` é opt-in.

### Alterado
- Tile do catálogo (Produtos e venda): nome longo empurra o preço para a linha de baixo em vez de quebrar letra a letra.

## [1.7.0] - 2026-11-24

Início e Nova venda (nota de voz 23/11, Onda 2). Sem mudança de OpenAPI nem migração.

### Alterado
- Tela inicial: arrastar módulo pelo bloco inteiro com toque longo 500 ms / tolerância 5 px (D-A1); toque curto continua abrindo o módulo.
- Card da peça na venda: preço e stepper (−/qtd/+) na coluna direita; selo de estoque com tom ok (teal), baixo (âmbar) ou zerado (vermelho).
- Nova venda (Dono): ação **Novo produto** no centro da 1ª linha (Escanear · Novo produto · Catálogo); assistente embutido mantém o carrinho.

## [1.6.1] - 2026-11-24

Tema alinhado ao ailow-index e avatar na marca (nota de voz 23/11, Onda 1.1 / M05). Sem mudança de OpenAPI nem migração.

### Alterado
- Fundo e superfícies iguais ao ailow-index (D-A5): escuro `#111214` / `#1c1e21` / `#4a5057`; claro `#eeeeeb` / `#ffffff` / `#c9c9c4`; `--ailow-topo` = superfície; `--ailow-superficie-2` um degrau entre superfície e borda.
- Avatar do usuário em azul ciano da marca (`--ailow-marca`) com letra `#111214` (`--ailow-sobre-marca`) nos 2 temas (D-A6; asserção do avatar em `selo-perfil` atualizada).

## [1.6.0] - 2026-11-24

Marca e topo (nota de voz 23/11, Onda 1 do plano `docs/planos/aprimoramentos-voz-2026-11-23/`). Sem mudança de OpenAPI nem migração.

### Alterado
- Nome do produto: **Ailow Cloud** no manifest, `<title>`, tela de carregamento e catálogo (D-A3); topo com wordmark "Ailow" / "Cloud" em 2 linhas ao lado do A.
- Ícones do PWA e tela de abertura no mesmo fundo `#111214` (sem a moldura azulada); `scripts/gerar-icones.mjs` gera tudo a partir do `logo.svg`, sem dependência.
- Selo de perfil (Dono/Vendedor) no baixo-centro do avatar, em tom neutro próprio (`--ailow-selo`); Trocar de usuário com `IconReplaceUser`; Sair com `IconDoorExit`.
- Seta de voltar, divisor e título do módulo na mesma linha em todas as telas com voltar (título 22 px, quebra sem mover a seta).

### Corrigido
- Avatar do usuário aparecia cinza (placeholder do Mantine cobria a cor); agora usa `--ailow-acao` com texto AA.

### Segurança
- Imagem do web passa a `nginx-unprivileged:1.31.7-alpine3.24` (mainline): o 1.30.6 tinha 6 CVEs (4 CRITICAL) corrigidas no 1.30.7, ainda sem imagem publicada.

## [1.5.0] - 2026-11-17

UX da Nova venda (nota de voz 17/11): cards com preço/estoque, paginação discreta, catálogo em 2 colunas, Finalizar em CTA. Sem mudança de OpenAPI nem migração.

### Adicionado
- `CartaoPecaVenda`: preço, badge de estoque (alerta se abaixo do mínimo do Dono) e stepper −/+ quando a peça já está no carrinho.
- Catálogo (wizard): grade 2×N em categoria/produto, ícone por nome da categoria, preço + estoque no card do produto.
- `GradeAcoes` com `destaque` (tile na cor de ação) — Finalizar da venda.

### Alterado
- Paginação da venda: “Por página” some quando a lista cabe numa página; seletor compacto (`xs`) quando aparece.

## [1.2.0] - 2026-11-16

UX Cloud (12 itens) em produção: OpenAPI 0.16.0 (aditivo), migração `preferencias_ui`.

### UX Cloud (12 itens; OpenAPI 0.16.0 aditivo; migração `preferencias_ui`)
- Marca: wordmark **Ailow** (sem ERP); logo SVG com `currentColor` alinhada a `--ailow-marca-texto`.
- Sessão: nome sem truncar + badge de perfil; **Trocar de usuário** na toolbar; QuemUsa com Badge.
- Home: drag-and-drop da ordem dos módulos (`@dnd-kit`); `GET/PUT /preferencias-ui` (ADR 018).
- Nova venda: sugestões (`GET /produtos/sugestoes-venda`, cascata mais vendidas → recentes → alfa); swatch de cor; grade **Escanear / Gerenciar / Finalizar**; paginação padrão 5 mantida.
- Carrinho: barra sticky com preenchimento marca + pulse; resumo com hierarquia reforçada; botão **Finalizar venda**.
- Protótipo: `docs/design/barra-carrinho.html`.

## [1.1.0] - 2026-11-16

UX mobile (rodadas 1 e 2) em produção: OpenAPI 0.15.0 (aditivo), 4 migrações expand; versão discreta no rodapé do app (`VITE_APP_VERSION` no build da tag).

### UX/UI rodada 2 (decisões do Pedro de 2026-11-16; OpenAPI 0.15.0, aditivo; 4 migrações expand)
- **Sair desvincula o aparelho** no servidor (`POST /acesso/desvincular`, migração `aparelhos.desvinculado_em`): o cookie antigo deixa de valer; entrar de novo pede e-mail e senha do Dono.
- **Pessoas:** o Dono corrige o nome (`PUT /usuarios/{id}`) e reativa um Vendedor desativado (`POST /usuarios/{id}/reativar`). PIN bloqueado avisa em toast.
- **Financeiro (ADR 015):** Nova receita (entrada manual, a receber ou já recebida) e Contas a receber (`POST /financeiro/receitas`, `GET /financeiro/contas-a-receber`; migração com CHECKs nomeados).
- **Produtos (ADR 017):** tamanhos e cores configuráveis por empresa na engrenagem do Novo produto (`/opcoes-grade`; migração `opcoes_grade`, RLS forçada, sem DELETE).
- **Listas (ADR 016):** paginação por cursor (`?depois=`, `proximo`) em produtos, clientes e fornecedores; busca acelerada por índice de trigramas (`pg_trgm`, função `ailow_busca`); "Carregar mais" no app; a página só volta à 1 quando a busca muda.
- **Vendas (ADR 014, opção 1, a confirmar):** "Refazer venda" no detalhe: cancela com motivo e reabre o carrinho com as peças e o cliente.
- Ficha do cliente abre depois do cadastro; seta do topo do Novo produto recua um passo como nos outros assistentes.
- ADRs da rodada de UX renumerados para 013–017 (a `main` já usava 011 e 012). Docs de entrega do curso em `docs/entrega/`.

### UX mobile, rodada 1 (S01–S16; API aditiva: `GET /vendas/lista`, `PUT /produtos/{id}`, `POST /produtos/{id}/arquivar`)
- Paleta única derivada da logo, contraste WCAG medido em código nos 2 temas (UXM-08); componentes novos listados em `docs/design-system/README.md` §3.
- Cadastros com 3+ campos viraram **assistente em passos** (novo cliente, fornecedor, novo pedido, dados da empresa): "Passo X de N", Voltar do sistema recua um passo, erro de passo em toast sem mover o botão.
- Ações em **grade** (`GradeAcoes`), **pop-up** ligado ao histórico (`Modal`), `CampoData` e `CampoDinheiro`; erros de formulário e de rede em toast (`avisarErro`).
- Listas com **paginação** no cliente e **busca ampla** (nome, código, preço, caracteres soltos); quando a API corta em 200 a tela também consulta `?q=` e avisa "Mostrando os primeiros 200; refine a busca." (S14c; paginação no servidor: ADR 016).
- Novo pedido (S15): o passo "De quem vai comprar?" ganhou busca de fornecedor (local + `?q=`); antes, com mais de 200 fornecedores, o recém-criado podia não aparecer.
- Verificação: E2E em 360×640 nos 2 temas (toques, rolagem lateral, tamanho de alvo, Voltar), conferindo o efeito pela API (L-0017).

### Corrigido
- Pipeline de deploy (L-0023; sem mudança de API): `ops/deploy/deploy.sh` agora converge ao **reaplicar a mesma tag** (serviço sem `UpdateStatus`, como o `web`, conta como convergido; a imagem na tag continua obrigatória), **espera o Swarm terminar a reversão** (`rollback_started` não é mais falha imediata) e, com a mesma tag, decide pelo estado real: exit 20 se a stack voltou a responder (antes dizia "reversão NÃO confirmada", exit 21, com tudo de pé). 3 cenários novos em `scripts/deploy-test.sh` (vermelhos antes, verdes depois; canário continua ok). Não exercitado em produção.

### Adicionado
- Diagnóstico do RNF-02 (sem mudança de limiar nem de API): `ops/k6/carga.js` marca a busca com `tipo` (`modelo` | `ampla`) e o resumo mostra o p95 de cada uma (informativo). 1ª rodada local: modelo p95 535 ms, ampla 507 ms, ou seja, a busca ampla **não** explica o p95.

### Documentação
- S14e, fechamento da S14 (sem mudança de código nem de API, OpenAPI continua 0.14.0): resultado do RNF-01/02 em produção com a `v1.0.1` (RNF-01 passou; **RNF-02 reprovou em 3 rodadas, incluindo uma medição pontual com 1,5 CPU que refutou a hipótese do teto de CPU**); decisão do Pedro de otimizar a busca ampla em sessão própria; EX-02 do deploy manual encerrada; primeira falha real do pipeline registrada (`rollback.md`); `docs/runbooks/dimensionamento-minimo.md` (configuração mínima para o pacote do curso).

## [1.0.1] - 2026-11-13

Primeira versão implantada **pelo pipeline** (workflow `Deploy`, run 43344269690, aprovado pelo Pedro; 106 s no servidor).

### Alterado
- Desempenho (RNF-02; sem mudança de API, OpenAPI continua 0.14.0): **compressão gzip no nginx do web** (`ops/web/nginx.conf`: JSON, JS, CSS, SVG e manifest; `gzip_min_length 1024`, nível 5, `Vary: Accept-Encoding`). A busca ampla de produtos (864 SKUs) mede **96,8 KiB → 22,3 KiB (4,3×)** e comprimir custa ~1,6 ms por resposta no nginx (medido em um PC, não na VPS). Teste no `stack-local.sh` (job `stack`): JS do app e `openapi.json` vêm em gzip, `Vary` presente e resposta pura sem `Accept-Encoding` (vermelho antes, verde depois). **Não é garantia de passar o RNF-02:** o efeito sobre o p95 só se confirma re-medindo na VPS com 50 usuários. Medidos e descartados como gargalo: montagem da resposta (~2 ms), validação Zod (~1 ms).

### Adicionado
- S14d, **pipeline de deploy** (ADR 012; sem mudança de API, OpenAPI continua 0.14.0): workflow `deploy.yml` (disparo manual com a tag; valida formato, existência, commit na `main` e as imagens no GHCR; job de implantação no Environment `producao` com **revisor obrigatório**, só `main`; chave SSH dedicada com host key fixada); `ops/deploy/ssh-entrada.sh` (comando forçado: aceita só `deploy vX.Y.Z`, serializa com `flock`, confere a tag na `main`) e `ops/deploy/deploy.sh` (backup antes; espera `api`/`web` e 3 `/health` seguidos; **reversão automática** para a tag anterior; códigos de saída 0/2/10/20/21). Testes sem VPS em `scripts/deploy-test.sh` (comando injetado, sucesso, health falhando ⇒ reversão, backup falhando ⇒ nada alterado, Swarm revertendo sozinho) mais um **canário** que reprova se a reversão quebrar, ambos no job `stack` do CI. Runbook de deploy reescrito (§2 pipeline, §2b emergência) e inventários de acessos, rotinas (R-05) e interfaces (I-07) atualizados. Encerra a exceção EX-02 depois do 1º deploy por ele em produção.

## [1.0.0] - 2026-11-13

Primeira versão em produção (`https://cloud.ailow.com.br`, VPS compartilhada com o Swarm da Copel). A `v0.1.0` (2026-11-12, mesmo código da `main` em `fcf532b`) foi a tag de teste que exercitou o `publicar.yml` e o deploy; a `v1.0.0` acrescenta só os arquivos de operação abaixo e a documentação com a evidência real, **sem mudança de API** (OpenAPI continua 0.14.0).

### Adicionado
- S14c, operação na VPS (sem mudança de API): **timer diário do backup** `ops/backup/systemd/` (`ailow-backup.service`/`.timer`, 06:00 UTC) com `OnFailure` para `ailow-backup-alerta.service` e `ops/backup/alerta.sh` (journal sempre; POST/ping em `/etc/ailow/alerta.env` se configurado). Evidência: stack no Swarm do host, `/health` 200 e `/metrics` 404 pela internet, HSTS, certificado Let's Encrypt, 4 fluxos do E2E contra o domínio, k6 smoke (p95 busca 209 ms, venda 170 ms), rollback ensaiado (`web` 37 s, `api` 71 s), backup real e restore-ensaio a partir do Drive cifrado (10,5 s com banco de teste). Inventários de acessos, rotinas e interfaces e os runbooks de deploy, rollback e backup atualizados com os números e as ressalvas.
- S14b, deploy portável (ADR 010; sem mudança de API, OpenAPI continua 0.14.0): **stack do Swarm** `ops/stack/ailow.yaml` (parametrizada por `TAG`, `DOMINIO`, `CERT_RESOLVER`, `PROXY_NETWORK`; segredos em Swarm secrets; rede `internal`; limites de memória/CPU), **imagem do web** (nginx sem root + `dist` do Vite, proxy da API, `/metrics` 404), Traefik mínimo para host novo (`ops/traefik/`), **backup cifrado** (`ops/backup/backup.sh`, rclone `crypt` → Drive) e **ensaio de restauração** (`restore-ensaio.sh`), `scripts/stack-local.sh` (valida a stack num Swarm descartável; job `stack` do CI), workflow `publicar.yml` (imagens no GHCR só em tag `vX.Y.Z`, com Trivy), job `imagem` agora escaneia também o web, runbooks (`backup.md`, deploy e rollback para Swarm) e inventários de auditoria (rotinas, interfaces, acessos). Teste novo trava a lista de rotas do nginx = a do Vite.

### Segurança
- S14, threat model #3 e #5 (SEC-07, SEC-17; OpenAPI 0.14.0): **rate limit por IP** em `POST /acesso/entrar` e `POST /admin/login` (`@fastify/rate-limit` 11.2.2; padrão 10 por 60 s; resposta `429 {erro: "muitas_tentativas"}` com `Retry-After`; `LOGIN_RATE_MAX`, `LOGIN_RATE_JANELA_S`) e **segredo TOTP do Admin cifrado em repouso** (AES-256-GCM, chave `TOTP_CHAVE` **obrigatória**, formato `v1.`). `TRUST_PROXY` (IPs/CIDRs) para ler o IP real atrás do proxy: o Fastify 5 não aceita número de saltos. **Quebra:** `criarAdmin` recebe a cifra; Admins de dev criados antes têm o segredo em claro e precisam ser recriados (`npm run admin:criar`). ADR 010 (hospedagem portável) aceito.

### Alterado
- Desempenho da venda (S13b2, ADR 009 opção A, RNF-01/02; OpenAPI continua 0.13.0, sem diff): o número da venda é alocado **por último** na transação, num só comando que também grava `vendas` e devolve o número, e a resposta é montada antes; a trava de `venda_sequencia` dura bem menos. Migração `20261117120000_vendas-fk-adiavel` (FKs de itens e pagamentos adiáveis; reversível). Movimentos de estoque e lançamentos **novos** gravam só "Venda"; o histórico do SKU e o Financeiro compõem "Venda N" na leitura (a API devolve o mesmo texto). Regra de numeração igual: sem buracos, sem repetição. `DB_POOL_MAX` (1 a 50; vazio = 10) configura o pool. **k6 com 50 VUs (esta máquina):** venda p95 1807 -> 309/333 ms, busca p95 957 -> 246/268 ms, erro 0%.
- Tela inicial: o aviso "em breve" só aparece se algum módulo ainda não estiver pronto.

### Adicionado
- E2E no CI (S13c): job `e2e` + `scripts/e2e.sh` (Postgres em contêiner, API e web construídos, empresa e segredos descartáveis) rodam os 4 fluxos críticos em Chromium 360×640 — nova venda (≤ 8 toques, RNF-04), receber compra, ponto e cancelar venda; cada um confere o efeito pela API (estoque, conta a pagar, estado do ponto). `E2E_CANARIO=1` refaz a venda com limite de 1 toque e exige falha (L-0006); `E2E_LIMITE_TOQUES` só aperta, nunca afrouxa o limite 8. Runbooks de deploy, rollback e migração de VPS em `docs/runbooks/` (escritos, **não ensaiados**: dependem da VPS, S14).
- Documentos da S13c (parcial): `docs/seguranca/threat-model.md`, `docs/arquitetura/c4.md` (contexto, contêineres, mapa de contextos), `docs/prd-checklist-10.md` (PRD §10 com evidência) e `docs/harness-adoption.md`.
- Carga e SLO (S13b, PRD §10.7, RNF-01/02/03; OpenAPI continua 0.13.0): **métricas RED** com `prom-client` 15.1.3 (`http_requests_total` e `http_request_duration_seconds` por método, rota **template** e classe de status; sem PII) em `GET /metrics`, protegido por Bearer `METRICS_TOKEN` (ausente = 404; fora do OpenAPI). **Alertas** de burn rate do SLO de "finalizar venda" (99,5% em 30 dias; 5xx queima, 409 não) em `ops/prometheus/alertas.yml`, validados com `promtool` (`bash scripts/alertas.sh`, job `alertas`). **k6** 2.3.0 em contêiner (`bash scripts/carga.sh smoke|carga|estresse`, `ops/k6/carga.js`) sobre o ambiente efêmero comum com o contrato (`scripts/lib/ambiente-efemero.sh`); CI: `carga-smoke` em todo PR e `carga.yml` manual (nada agendado). **Resultado:** o smoke passa; a carga de 50 VUs **reprova** RNF-01/02 (serialização pela numeração da venda), ver o diário da S13b.
- Qualidade do contrato (S13a, PRD §10.6; OpenAPI continua 0.13.0): **Spectral** (`npm run lint:openapi`, falha em aviso, dentro do `verify`) sobre `docs/openapi.json`, que agora é versionado e gerado (`npm run openapi:gerar`); `operationId` único em toda operação, `info`/`servers`, tag `saude` e o 200 binário de `GET /empresa/logo` e `POST /etiquetas`; o 400 de validação passa a constar em toda rota com entrada. **Schemathesis** (`bash scripts/contrato.sh`, job `contrato` no CI): API real + Postgres em contêiner, 68 de 69 operações, 3485 casos, 0 falhas (exclui só `/acesso/sair`, `positive_data_acceptance` e `unsupported_method`, justificados no script).
- Pessoas / ponto (S12, RF-PES-01/02/03, ADR 008 proposto; OpenAPI 0.13.0): `GET /pontos/estado`, `POST /pontos` (alterna entrada/saída com a hora do servidor; corpo vazio), `GET /pontos/espelho?mes=` (Vendedor só o próprio, 403 se pedir outro; Dono vê todos ou filtra por `usuario_id`). **Só o Dono ajusta:** `POST /pontos/manual` (adiciona), `PUT /pontos/{id}` (muda o horário), `POST /pontos/{id}/excluir`, sempre com **motivo**, dia + `HH:MM` de São Paulo e sem horário futuro. Depois de cada ajuste as marcas ativas precisam continuar alternando (409 `comecar_com_entrada`/`nao_alterna`/`horario_repetido`, validado sob lock por usuário); excluir é lógico e tudo vai para o log imutável `pontos_ajustes` (autor, motivo, antes/depois); a marca ajustada aparece como "ajustado". Toque duplo em menos de 30 s dá 409 `muito_rapido`. Dia e mês no fuso de São Paulo; o turno pertence ao dia e ao mês da entrada; entrada sem saída aparece "em aberto" e não conta horas. Migrações `20261116120000_pessoas` + `20261116180000_pontos-ajustes` (RLS; o runtime não apaga linha nem muda tipo/dono). Tela Pessoas (botão grande, espelho do mês e, para o Dono, adicionar/ajustar/excluir).
- Compras (S11, RF-COM-01…05, RN-11; OpenAPI 0.11.0): `GET/POST/PUT /fornecedores`, `GET/POST/PUT /compras`, `POST /compras/{id}/enviar` (link WhatsApp), `POST /compras/{id}/receber` (estoque + parcelas no Financeiro, atômico), `GET /compras/relatorio` (mês por fornecedor). Só Dono. Migração `20261115120000_compras` (RLS; tipo de movimento `compra`). Telas Pedidos, Fornecedores e Relatório. `produtos.fornecedor` texto permanece (contract da ADR 006 fica para depois).
- Clientes (S09 + S09b, RF-CLI-01…05, D8, ADR 007 aceito; OpenAPI 0.9.0): `GET/POST /clientes`, `GET/PUT /clientes/{id}`, `POST /clientes/{id}/aviso-lgpd` (Dono e Vendedor); `POST /clientes/{id}/inativar|reativar` e `DELETE /clientes/{id}` (só Dono); lista com `situacao=ativos|inativos` (inativos só Dono). Cadastro mínimo (nome + celular); **celular brasileiro de 11 dígitos, único por empresa**; busca por nome (sem acento) ou celular; ficha com WhatsApp, aviso LGPD, **edição**, **inativar/reativar** e **exclusão real** (confirmação). Migrações `20261113120000_clientes` + `20261113180000_clientes-inativar-excluir` (`ativo` no lugar de `anonimizado_em`; `DELETE` ao runtime). Auditoria só com id do cliente. A ficha lista as compras a partir da S10.
- Vendas (S10, RF-VEN-01…10, RN-02/07/08, RNF-04; OpenAPI 0.10.0): `POST /vendas` (atômica: trava o SKU, baixa o estoque, lança uma entrada paga por forma), `GET /vendas/{id}`, `POST /vendas/{id}/cancelar` (devolve estoque e estorna o caixa; a venda fica cancelada), `GET /vendas/relatorio` (dia/mês; Vendedor só o próprio dia), `GET /vendas/por-cliente/{clienteId}`, `GET /skus/por-codigo`. Cliente por celular, criado na hora se faltar o nome; desconto em % (inteiro, piso) ou R$; várias formas. Migração `20261114120000_vendas` (RLS, sem DELETE; venda→cliente `ON DELETE SET NULL`). Tela Nova venda (busca, câmera nativa, carrinho, fechamento, comprovante, relatório) e histórico na ficha. Toque no caminho Pix = clique em controle, não tecla.
- Segurança do log (S09): o log de requisições **descarta a query string** (a busca de clientes leva nome ou celular na URL), com teste.

### Alterado
- ADR 007 (S09b, decisão do Pedro): "excluir" deixa de ser anonimizar e passa a ser **apagar a linha** ou **inativar**; edição de nome/celular entra agora; a rota `POST …/anonimizar` some.
- Etiquetas com QR (S08, RF-PRO-06, ADR 003 proposto; OpenAPI 0.7.0): `POST /etiquetas` (só Dono) devolve um **PDF para bobina de 33 × 22 mm em 3 colunas, uma fileira por página**, gerado na API com `pdfkit` 0.20.2; QR vetorial só com o código do SKU (`uqr`, versão 1, correção M, zona de silêncio de 4 módulos, módulo de 0,5 mm = 4 pontos a 203 dpi) e texto legível (nome, tamanho em destaque, cor, preço, código), **sem custo nem fornecedor** (RF-PRO-07). Até 999 etiquetas por PDF; SKU de outra empresa, inexistente ou de produto inativo dá 404 sem PDF. Tela "Etiquetas" em Produtos (só Dono): busca, quantidade por SKU, "Usar o estoque", resumo de fileiras e etiquetas em branco, download `etiquetas-AAAA-MM-DD.pdf`. Testes leem o PDF com `pdfjs-dist` (dependência só de teste). **Geometria a calibrar na 1ª impressão** (ver ADR 003).
- Logo da empresa via UI (RF-CFG-02): `PUT/DELETE/GET /empresa/logo` (PNG/JPEG/WebP ≤ 512 KiB, bytea + MIME em `empresas`, sem SVG); Configurações > Empresa envia/troca/remove; placeholder do app quando não há logo. OpenAPI 0.5.1; `@fastify/multipart` 10.1.8.
- `npm run dev:parar` — encerra Postgres embutido e libera portas 54329/3000/5173 (L-0012).
- Monorepo com npm workspaces: `apps/api`, `apps/web`, `packages/shared`; `npm run verify` único na raiz (lint, tipos, testes e build).
- API Fastify 5 + Zod 4 com `GET /health`, `GET /openapi.json` (OpenAPI 3.1), logs JSON com `request_id` e configuração validada por variável de ambiente (falha cedo).
- PostgreSQL 18 com migrações SQL reversíveis; tabelas `empresas` e `categorias` com RLS forçada por `empresa_id` e o papel de runtime `ailow_app`; teste de integração de isolamento entre empresas.
- Docker Compose local (Postgres com healthcheck, migração one-shot, API não-root com `read_only`).
- CI no GitHub Actions: `verify`, `seguranca-segredos` (gitleaks), `seguranca-sast` (Semgrep), `seguranca-sca` (npm audit), `imagem` (Trivy) e `compose` (smoke do Compose); actions fixadas por SHA.
- ADR 001 (stack) e ADR 002 (multi-tenant com RLS), `CLAUDE.md`/`AGENTS.md`, `CONTRIBUTORS.md` e template de PR.

- Acesso (S04): empresas e usuários Dono/Vendedor; login do Dono (e-mail + senha, argon2id + pepper), aparelho vinculado, "Quem está usando?" + PIN de 4 dígitos com bloqueio após 5 erros, sessão no servidor (cookie httpOnly/Secure/SameSite=Strict, inatividade por empresa e validade de 12 h), sair/derrubar/desativar, trilha de auditoria; Admin da plataforma com TOTP (criar empresa + Dono, redefinir senha do Dono). Migração `20261111120000_acesso` (reversível), ADR 004, testes de isolamento 2 empresas × 2 perfis.

- Shell PWA (S05): app instalável (manifest, ícones, service worker mínimo que só guarda a casca estática e nunca a API); fluxo Entrar → "Quem está usando?" → PIN → tela inicial 3×N filtrada por perfil, tratamento de PIN errado (tentativas restantes), usuário bloqueado e sessão expirada; trava por inatividade alinhada ao limite do servidor (`GET /acesso/eu` agora informa `inatividade_minutos`).
- Configurações (S05, só Dono): usuários (criar Vendedor, redefinir PIN, desbloquear, derrubar sessões, desativar, trocar o próprio PIN), dados da empresa, trava por inatividade, markup padrão (em pontos-base, inteiro) e categorias com atributos. API: `GET/PUT /empresa`, `GET/POST /categorias`, `PUT /categorias/{id}` (OpenAPI 0.3.0). Migração reversível `20261111180000_configuracoes` (colunas novas em `empresas` e `categorias`; RLS e GRANT já existentes cobrem).
- Logo placeholder (S05): `apps/web/public/logo.svg` no topo quando a empresa ainda não enviou logo própria (RF-CFG-02 completo depois — ver item no topo deste changelog).
- Financeiro (S06, só Dono): lançamentos imutáveis (RF-FIN-01) com tipo entrada/saída, origem (venda, compra, despesa, estorno + id), categoria, valor em centavos inteiros, forma de pagamento, vencimento, pago em e status; **interface pública em processo** (`registrarLancamento`, `estornarLancamento`, `pagarLancamento` em `apps/api/src/financeiro/lancamentos.ts`) que Vendas/Compras chamarão dentro da própria transação (RF-FIN-06, ADR 005, teste de fronteira); nova despesa em aberto ou já paga, contas a pagar por situação (vencidas, hoje, próximos 7 dias), marcar como pago, estorno com motivo (RN-06: sem DELETE e sem UPDATE de valor nem para o papel de runtime, provado no banco) e relatório do dia/mês por forma de pagamento e por categoria no fuso de São Paulo. API: `POST /financeiro/despesas`, `GET /financeiro/contas-a-pagar`, `POST /financeiro/lancamentos/{id}/pagar|estornar`, `GET /financeiro/extrato|relatorio` (OpenAPI 0.4.0). Migração reversível `20261111200000_financeiro` (tabela `lancamentos`, RLS forçada, GRANT por coluna). Telas no app (360×640, dois temas): menu Financeiro, Nova despesa, Contas a pagar e Relatório com extrato do dia e estorno.
- Financeiro, ajustes da revisão do ADR 005 (OpenAPI 0.5.0, migração reversível `20261112120000_categorias-tipo-e-sem-boleto`): **duas listas de categorias**, de produto e financeiras (`categorias.tipo`; `GET /categorias?tipo=`, `POST /categorias` aceita `tipo`, sem tipo = produto; financeira não tem atributos; empresa nova recebe as financeiras padrão; abas Produtos/Financeiras em Configurações); a despesa só aceita categoria financeira ativa (`400 categoria_invalida`) e o seletor da tela lista só essas; **estornar uma venda inteira** (RN-08): `estornarOrigem` na interface pública e `POST /financeiro/vendas/{id}/estornar`, com botão "Estornar venda" no extrato (todos os pagamentos de uma vez, sem estorno em dobro); limite do nome da categoria no lançamento passa de 40 para 60 caracteres (o nome da categoria já aceitava 60).
- Teste que liga as rotas da API à lista de prefixos do proxy do app web (uma rota nova sem entrada no proxy dava 404 no navegador com tudo verde).
- Produtos e estoque (S07, ADR 006 proposto; OpenAPI 0.6.0; migração reversível `20261112180000_produtos`): tabelas `produtos`, `skus` (produto × tamanho × cor, código curto `PPPP-TT-CCC`) e `movimentos_estoque`, todas com RLS forçada, política `isolamento_empresa` e GRANT explícito; **movimentos imutáveis** (só `SELECT`/`INSERT` para o papel de runtime) com autor, motivo, quantidade com sinal, saldo depois e id da venda quando de venda (RN-08, índice único contra baixa em dobro); **saldo nunca negativo** por `CHECK` no banco e por `UPDATE` condicional com a linha travada (RN-03, testado sob concorrência no limite); interface pública `registrarMovimento` para Vendas/Compras na própria transação, com teste de fronteira (só `src/produtos/` toca as tabelas). API: `GET/POST /produtos` (cadastro com SKUs, códigos e estoque inicial; busca por nome sem acento, código e preço), `POST /skus/{id}/estoque` (entrada/ajuste, só Dono), `GET /skus/{id}/movimentos` e `GET /estoque/alertas` (SKUs abaixo do mínimo). **O Vendedor vê produto, preço e estoque; custo, fornecedor e mínimo nem existem na resposta** (RF-PRO-07, teste com 2 empresas × 2 perfis sobre o texto cru). Preço sugerido = custo × (1 + markup) em centavos inteiros, arredondado ao centavo (RN-05; sempre editável). Telas (360×640, dois temas): lista e busca, assistente "Novo produto" em 6 passos, folha do SKU com QR gerado no aparelho (`uqr` 0.1.3; decodificado por leitor independente), entrada/ajuste com histórico e **aviso vermelho de estoque baixo na tela inicial do Dono**; Produtos deixa de ser "em breve". Regras puras compartilhadas em `@ailow/shared/puro` (sem Zod no navegador). Uma categoria em uso por produto não é apagada (o banco recusa; só se desativa).
- Desenvolvimento sem Docker: `npm run dev:db` (Postgres embutido persistente, banco separado dos testes), `dev:seed`, `dev:api` (COOKIE_SECURE=false só no dev) e `dev:web` (proxy do Vite para a API, mesma origem).

### Removido
- Forma de pagamento `boleto` (contrato, banco e telas): o v1 usa dinheiro, Pix, débito e crédito.

### Corrigido
- Achados do Schemathesis (S13a): texto com caractere nulo (U+0000) em query, caminho ou corpo respondia **500** (o Postgres não o guarda) e agora é 400 em qualquer rota; `PUT /empresa/logo` com `Content-Type` que não é multipart (ou multipart sem boundary) respondia 500 ou 406 e agora é 400 `requisicao_invalida`.
- Postgres embutido (testes locais e `dev:db`) nascia em WIN1252 no Windows e dava 500 com emoji; agora nasce em UTF-8 com ICU pt-BR (L-0018). Um `.dev-data/pg` antigo precisa ser recriado.
- Teste SEC-16 do PIN nos logs: asserção imune a coincidência em `time`/UUID (L-0011).
- Proxy do app web (dev): `/categorias?tipo=…` não era repassado à API (o padrão só aceitava `/` ou o fim depois do prefixo; agora aceita `?`), e um teste confere o padrão contra URLs reais, com query string.
- Relatório do Financeiro: depois de um estorno, os totais do topo (Entrou, Saiu, Saldo, por forma e por categoria) agora são recarregados junto com a lista; antes só a lista mudava.

### Alterado
- ADR 004 (acesso/sessão/PIN/TOTP) **aceito** (2026-11-12).
- Nova variável obrigatória `AUTH_PEPPER` (e opcional `COOKIE_SECURE`) na API, no Compose e no CI.
- Lockfile único na raiz (removido o `package-lock.json` de `apps/web`).
