-- Up Migration
-- PR14a / ADR 020 (adendo): código curto do valor de eixo na etiqueta. Expand puro: coluna nula, nada existente muda.
-- Regra: sufixo do QR = codigo se houver, senão o nome (valores antigos de 1 a 3 caracteres seguem iguais).
-- O código não é editável depois (sem GRANT de UPDATE): mudar o código mudaria QRs já impressos.
-- GRANT: o INSERT de tabela de valores_eixo já cobre a coluna nova; o UPDATE de coluna continua só nome/amostra/ativa.
-- Sem triggers em valores_eixo; sku_valores só referencia valor_id (FK), então nada a ajustar.

ALTER TABLE valores_eixo ADD COLUMN codigo text CHECK (codigo ~ '^[A-Z0-9]{1,3}$');

CREATE UNIQUE INDEX valores_eixo_codigo_idx ON valores_eixo (empresa_id, eixo_id, codigo) WHERE codigo IS NOT NULL;

-- Down Migration
-- Descarta os códigos (os SKUs já criados guardam o código completo em skus.codigo, que não muda).
DROP INDEX valores_eixo_codigo_idx;
ALTER TABLE valores_eixo DROP COLUMN codigo;
