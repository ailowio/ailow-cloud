-- Up Migration
-- PR04 (ADR 020, D-P1/D-P2): a Modelagem (Slim/Plus) vira eixo de grade e o custo passa a poder variar por SKU.
-- Expand: só afrouxa e acrescenta; nenhum dado existente muda (produtos antigos mantêm o porte; SKUs antigos ficam
-- com custo NULL = usam o custo do produto).

-- D-P1: o porte deixa de ser obrigatório. O CHECK (porte IN ('slim','plus')) continua: NULL passa (UNKNOWN), valor inventado não.
ALTER TABLE produtos ALTER COLUMN porte DROP NOT NULL;

-- D-P2: custo próprio do SKU (RN-01: centavos inteiros). NULL = herda `produtos.custo_centavos`.
-- RF-PRO-07: a API só o seleciona para o Dono, como o custo do produto.
ALTER TABLE skus ADD COLUMN custo_centavos integer CHECK (custo_centavos BETWEEN 0 AND 2000000000);

-- O runtime só podia mudar saldo e mínimo do SKU; ganha também o custo (Dono edita pela API). Nada mais muda.
GRANT UPDATE (custo_centavos) ON skus TO ailow_app;

-- Down Migration
-- Descarta os custos por SKU (perda de dado, OPS-11: só em ambiente sem esses ajustes). Se já existir produto sem porte,
-- o SET NOT NULL falha de propósito (não inventamos Slim/Plus): corrija os produtos antes de voltar.
REVOKE UPDATE (custo_centavos) ON skus FROM ailow_app;
ALTER TABLE skus DROP COLUMN custo_centavos;
ALTER TABLE produtos ALTER COLUMN porte SET NOT NULL;
