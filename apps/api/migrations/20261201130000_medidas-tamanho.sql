-- Up Migration
-- PR05 / D-P3: tabela de medidas (cm) por tamanho, por empresa. Expand puro: tabela nova, nada existente muda.
-- Medidas em centímetros INTEIROS (a tabela da Marcant só tem inteiros; decimal pode virar outra migração).
-- `tamanho` é o código de tamanho do SKU (1 a 3 letras/números, como skus.tamanho), sem FK: a tabela é de consulta.
-- O PUT substitui a tabela inteira (DELETE + INSERT na mesma transação), por isso o GRANT tem DELETE e não tem UPDATE.

CREATE TABLE medidas_tamanho (
  empresa_id  uuid NOT NULL REFERENCES empresas (id) ON DELETE RESTRICT,
  tamanho     text NOT NULL CHECK (tamanho ~ '^[A-Z0-9]{1,3}$'),
  medida      text NOT NULL CHECK (medida IN ('embaixo_busto', 'busto', 'cintura', 'quadril')),
  min_cm      smallint NOT NULL CHECK (min_cm BETWEEN 0 AND 300),
  max_cm      smallint NOT NULL CHECK (max_cm BETWEEN 0 AND 300),
  seq         bigint GENERATED ALWAYS AS IDENTITY,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, tamanho, medida),
  CHECK (min_cm <= max_cm)
);

ALTER TABLE medidas_tamanho ENABLE ROW LEVEL SECURITY;
ALTER TABLE medidas_tamanho FORCE ROW LEVEL SECURITY;
CREATE POLICY isolamento_empresa ON medidas_tamanho
  FOR ALL TO ailow_app
  USING (empresa_id = (SELECT nullif(current_setting('app.empresa_id', true), '')::uuid))
  WITH CHECK (empresa_id = (SELECT nullif(current_setting('app.empresa_id', true), '')::uuid));
GRANT SELECT, INSERT, DELETE ON medidas_tamanho TO ailow_app;

-- Down Migration
DROP TABLE IF EXISTS medidas_tamanho;
