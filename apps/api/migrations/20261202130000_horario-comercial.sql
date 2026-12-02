-- Up Migration
-- S26 (F1, D-G7, ADR 022): horário comercial da empresa, por dia da semana.
-- Mudança aditiva (expand): uma coluna nova em `empresas` com default e um CHECK; nada existente é alterado.
-- RLS (ENABLE + FORCE + política isolamento_empresa) e GRANT de `empresas` são por tabela (ADR 002) e já cobrem a coluna nova.
--
-- Formato: array jsonb de 7 itens, índice 0 = domingo ... 6 = sábado; cada item é {"fechado": true} ou
-- {"abre": "HH:MM", "fecha": "HH:MM"} (passo de 15 min, abre < fecha). Fuso do negócio: America/Sao_Paulo.
-- O DEFAULT é o padrão de configuração (D-G7: domingo fechado, segunda a sábado 09:00–17:00) e vale para as
-- empresas existentes (o Postgres preenche a coluna nova com o default) e para as novas; não é dado de negócio.

ALTER TABLE empresas
  ADD COLUMN horario_comercial jsonb NOT NULL DEFAULT
    '[{"fechado":true},{"abre":"09:00","fecha":"17:00"},{"abre":"09:00","fecha":"17:00"},{"abre":"09:00","fecha":"17:00"},{"abre":"09:00","fecha":"17:00"},{"abre":"09:00","fecha":"17:00"},{"abre":"09:00","fecha":"17:00"}]'::jsonb,
  ADD CONSTRAINT empresas_horario_comercial_valido CHECK (
    jsonb_typeof(horario_comercial) = 'array'
    AND jsonb_array_length(horario_comercial) = 7
    -- Nenhum item pode ser diferente de "fechado" ou de um par abre/fecha válido (HH:MM de 15 em 15, abre < fecha).
    AND NOT jsonb_path_exists(
      horario_comercial,
      '$[*] ? (!(@.fechado == true) && !(
        @.abre like_regex "^([01][0-9]|2[0-3]):(00|15|30|45)$"
        && @.fecha like_regex "^([01][0-9]|2[0-3]):(00|15|30|45)$"
        && @.abre < @.fecha
      ))'
    )
  );

-- Down Migration
ALTER TABLE empresas
  DROP CONSTRAINT empresas_horario_comercial_valido,
  DROP COLUMN horario_comercial;
