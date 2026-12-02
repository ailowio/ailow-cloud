-- Up Migration
-- S07 (G2, D-G2/D-G6, ADR 021): CPF, aniversário e endereço do cliente, todos opcionais.
-- Mudança aditiva (expand): só colunas NULL novas; nada existente é alterado e as linhas atuais continuam válidas.
-- A RLS e a política isolamento_empresa já cobrem a tabela inteira (ADR 002); índices e restrições existentes não mudam.

ALTER TABLE clientes
  -- Só 11 dígitos. Os dígitos verificadores são validados em packages/shared (Zod); o banco é a segunda trava de formato.
  -- Sem UNIQUE: o mesmo CPF pode estar em mais de um cadastro (ADR 021).
  ADD COLUMN cpf         text CHECK (cpf ~ '^[0-9]{11}$'),
  -- Aniversário (só a data). "Não futura" e "a partir de 1900" não cabem em CHECK (now() é volátil) e vivem no Zod.
  ADD COLUMN nascimento  date,
  ADD COLUMN cep         text CHECK (cep ~ '^[0-9]{8}$'),
  ADD COLUMN logradouro  text CHECK (length(btrim(logradouro)) BETWEEN 1 AND 100),
  ADD COLUMN numero      text CHECK (length(btrim(numero)) BETWEEN 1 AND 20),
  ADD COLUMN complemento text CHECK (length(btrim(complemento)) BETWEEN 1 AND 60),
  ADD COLUMN bairro      text CHECK (length(btrim(bairro)) BETWEEN 1 AND 60),
  ADD COLUMN cidade      text CHECK (length(btrim(cidade)) BETWEEN 1 AND 60),
  -- A lista das 27 UFs vive no Zod; aqui só o formato (2 letras maiúsculas).
  ADD COLUMN uf          text CHECK (uf ~ '^[A-Z]{2}$');

-- INSERT já é da tabela inteira (migração 20261113120000); o UPDATE é por coluna, então as novas precisam de GRANT.
-- Nada de DELETE novo: excluir o cliente apaga a linha e, com ela, todos estes dados (ADR 021).
GRANT UPDATE (cpf, nascimento, cep, logradouro, numero, complemento, bairro, cidade, uf) ON clientes TO ailow_app;

-- Down Migration
-- Descarta os dados extras (CPF, aniversário, endereço): só em ambiente sem esses dados reais (OPS-11).
-- Os GRANTs de coluna caem junto com as colunas.
ALTER TABLE clientes
  DROP COLUMN uf,
  DROP COLUMN cidade,
  DROP COLUMN bairro,
  DROP COLUMN complemento,
  DROP COLUMN numero,
  DROP COLUMN logradouro,
  DROP COLUMN cep,
  DROP COLUMN nascimento,
  DROP COLUMN cpf;
