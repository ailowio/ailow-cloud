# ADR 022 — Horário comercial da empresa

- **Status:** aceito (02/12/2026).
- **Decisor:** Pedro (D-G7, 01/12/2026). **Tier:** B.
- **Plano:** `docs/planos/aprimoramentos-geral-2026-12-01/plano.md` (sessão S26, item F1; a S27 usa o horário nos badges de ponto).
- **Relacionados:** ADR 002 (multi-tenant + RLS), ADR 008 (ponto), ADR 018 (preferências por usuário).

## Contexto

O Pedro quer informar, em Configurações › Empresa, o horário em que a loja funciona; a partir dele o app avisa quem esqueceu de bater o ponto (S27, D-G8). Padrão decidido (D-G7): 9h às 17h, de segunda a sábado, domingo fechado, editável por dia da semana. O horário é da **empresa** (um por empresa), lido por Dono e Vendedor e gravado só pelo Dono.

## Decisão

1. **Onde guardar:** coluna `empresas.horario_comercial jsonb NOT NULL` na própria tabela `empresas`. A RLS (ENABLE + FORCE + política `isolamento_empresa`) e o GRANT de `empresas` são por tabela (ADR 002) e já cobrem a coluna; nenhuma tabela nova.
2. **Formato:** array de **7 itens**, índice 0 = domingo ... 6 = sábado (igual a `Date#getDay`). Cada item é `{"fechado": true}` ou `{"abre": "HH:MM", "fecha": "HH:MM"}`, com `abre < fecha` e minutos em **passo de 15** (00, 15, 30, 45). Sem horário de almoço nesta versão: um intervalo por dia.
3. **Validação em duas camadas:** Zod em `packages/shared` (`horarioComercialSchema`, erro 400 na API) e um CHECK no banco (`empresas_horario_comercial_valido`: array de 7 e cada item `fechado` ou par válido), para que nem um acesso fora da API grave lixo.
4. **Fuso:** `America/Sao_Paulo`. A função pura `horarioDoDia(horario, data, fuso?)` (shared, também em `@ailow/shared/puro`) devolve o expediente do **dia de São Paulo** do instante dado (dia da semana, aberto/fechado, abre/fecha em texto e em minutos); perto da meia-noite UTC o dia é o de SP.
5. **API:** `GET /empresa/horario-comercial` (qualquer sessão: Dono e Vendedor) e `PUT /empresa/horario-comercial` (só Dono; substitui os 7 dias; registra o evento `horario_comercial_alterado`). Corpo e resposta: `{ "dias": [ ... ] }`. Fica separado de `PUT /empresa`, que recebe o conjunto de dados da empresa e é Dono-only.
6. **Empresas existentes e novas:** a migração `20261202130000_horario-comercial.sql` usa o padrão como `DEFAULT` da coluna, então toda empresa existente ganha seg–sáb 09:00–17:00 (domingo fechado) e toda nova nasce igual. É **dado de configuração padrão**, não dado de negócio; a migração não insere linhas nem lê dados da empresa. Down: remove o CHECK e a coluna (perde o horário configurado).
7. **UI:** menu de Configurações ganha "Horário comercial" ao lado de Empresa (um cartão por dia: Aberto/Fechado + abre/fecha, listas de 15 em 15 minutos, Salvar). O assistente em passos de "Empresa" não mudou para não alterar o fluxo e os testes existentes.

## Alternativas descartadas

- **Tabela por dia** (`horarios_comerciais(empresa_id, dia_semana, abre, fecha)`): normalizada, mas exige tabela de negócio nova (RLS forçada, política, GRANT, teste de isolamento), 7 linhas por empresa para backfill por migração (dado gravado por empresa em produção) e transação para trocar os 7 dias de uma vez. O ganho (consultar por dia em SQL) não é necessário: o horário é sempre lido inteiro e usado em código.
- **Coluna JSON sem CHECK, só validada na API:** mais simples, mas qualquer escrita direta deixaria dado inválido que a S27 teria de tratar.
- **Horário único para todos os dias:** não cobre domingo fechado nem sábado mais curto (o próprio Pedro pediu por dia da semana).
- **Em `preferencias_ui` (ADR 018):** é por usuário; o horário é da empresa.
- **Colunas `abre_seg`, `fecha_seg`, ...:** 14 colunas, difícil de evoluir (almoço, exceções).

## Consequências

- **Fuso fixo** em São Paulo (a empresa é do Brasil); outro fuso exigiria coluna própria. Horário de verão não existe hoje no Brasil; a função usa o banco de fusos do runtime.
- **Sem almoço nem exceções** (feriados, dia especial): fora desta versão. O formato permite evoluir (por exemplo, acrescentar um campo opcional ao item) sem trocar o array.
- A migração é aditiva (expand) e reversível; testes de migração existentes que descem N etapas contam com mais uma (D-G18).
- Conferido para esta decisão (L-0020): `empresas` tem RLS ENABLE+FORCE e política `isolamento_empresa` por `id`, GRANT de tabela (SELECT, INSERT, UPDATE, DELETE) sem GRANT por coluna, sem triggers; CHECKs existentes (`telefone`, `endereco`, `markup_bps`, logo) não interferem; nenhuma FK nova.
