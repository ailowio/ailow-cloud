# ADR 020 — Modelagem como eixo de grade e custo por variação

- **Status:** aceito (01/12/2026).
- **Decisor:** Pedro. **Tier:** B.
- **Plano:** `docs/planos/aprimoramentos-produtos-2026-12-01/plano.md` (D-P1, D-P2; sessão PR04).
- **Relacionados:** ADR 006 (produto/SKU; revisa a decisão 1 e a alternativa 4), ADR 019 (eixos de grade), ADR 002 (RLS).

## Contexto

O ADR 006 fixou o **porte** (Slim/Plus) como atributo obrigatório do produto e o **custo** como atributo só do produto. Na prática a Marcant trata a modelagem como mais uma dimensão da grade (como tamanho e cor) e há variações cujo custo difere do geral. Com os eixos configuráveis (ADR 019) a modelagem cabe na grade sem coluna especial.

## Decisão

1. **D-P1 — Modelagem é eixo de grade.** Eixo "Modelagem" (valores Slim, Plus) vive na biblioteca de eixos e multiplica variações, ligado só às categorias que o usarem (ADR 019). `produtos.porte` deixa de ser obrigatório: a migração só afrouxa (`DROP NOT NULL`, CHECK mantido); produtos antigos mantêm o valor. API: `porte` opcional na criação; na edição, ausente mantém, `null` limpa.
2. **D-P2 — Custo geral + ajuste por variação.** Nova coluna `skus.custo_centavos integer NULL CHECK (0..2.000.000.000)`; `NULL` = usa `produtos.custo_centavos`. Custo efetivo = `COALESCE(sku, produto)`. Editável na criação (por SKU) e depois por `PUT /skus/:id/custo` (só Dono). A resposta só o inclui ao Dono (RF-PRO-07): `custo_centavos` (próprio, nulo = herda) e `custo_efetivo_centavos`.
3. **Compras não muda.** O pedido de compra grava o custo digitado por item (`itens_pedido_compra.custo_unitario_centavos`) e não lê o custo do produto; nada a ajustar nesta PR.
4. **Empresas existentes.** Nenhum dado é inserido por migração. O eixo Modelagem entra no seed de estrutura; para empresas já em uso, a criação do eixo é ação do Dono na UI (Onda 5, PR14).

## Alternativas descartadas

- **Porte como atributo do produto** (status quo): Slim e Plus continuam dois produtos, com cadastro duplicado e sem estoque/etiqueta por modelagem na mesma ficha.
- **Custo por tamanho** (tabela de custo por valor de eixo): rígido e mais complexo; o custo real varia por variação e por exceção, não por regra de eixo. O ajuste por SKU cobre o caso com uma coluna.
- **Backfill do porte para o eixo por migração**: grava dado por empresa em produção; fica para ação explícita.

## Consequências

- Migração `20261201120000_produtos-modelagem-custo-sku.sql` (expand; down testada). O down perde os custos por SKU e falha de propósito se houver produto sem porte.
- Contrato: `produtoSchema.porte` passa a `nullable`; clientes que assumem `porte` string precisam tratar nulo (web: PR14).
- Valor de eixo extra no SKU é 1 a 3 letras/números (código `PPPP-TT-CCC-XXX`): "Slim"/"Plus" exigirão uma sigla (ex.: SLI/PLU) ou relaxar a regra do sufixo; decisão da PR14.

## Adendo (01/12/2026) — código do valor na etiqueta

- **Status:** decisão do orquestrador sob a delegação do Pedro em 01/12, **para revisão dele**.
- **Decisão:** `valores_eixo.codigo text NULL` (1 a 3 letras/números, único por eixo quando preenchido; migração `20261201140000_valores-eixo-codigo.sql`, expand, down testada). O sufixo do QR é o `codigo` se houver, senão o nome (valores antigos de 1 a 3 caracteres não mudam). Nome de valor de eixo texto pode ter até 30 caracteres **se** houver código; sem código vale a regra antiga. O código não é editável depois (QRs impressos). Na criação de produto o extra referencia o valor pelo código (ou pelo nome); a API resolve o valor. Seed: Slim = SLI, Plus = PLU.
- **Alternativas descartadas:** (1) código derivado do nome: muda se renomear e colide em prefixos iguais; (2) siglas no nome (SLI/PLU): tira a legibilidade pedida.
- **Limite conhecido:** um valor sem código chamado "SLI" e outro com código "SLI" no mesmo eixo gerariam o mesmo sufixo; o índice único só cobre `codigo`. Improvável (o Dono vê os nomes); não tratado.
