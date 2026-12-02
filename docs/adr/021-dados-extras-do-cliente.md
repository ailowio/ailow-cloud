# ADR 021 — Dados extras do cliente: CPF, aniversário e endereço

- **Status:** proposto (01/12/2026), para assinatura do humano (decisão estrutural: dado pessoal novo).
- **Decisor:** Pedro. **Tier:** B.
- **Plano:** `docs/planos/aprimoramentos-geral-2026-12-01/plano.md` (D-G2, D-G6; sessão S07, item G2).
- **Relacionados:** ADR 007 (clientes: celular único, inativar, excluir), ADR 002 (RLS), ADR 016 (lista paginada).

## Contexto

O cadastro guarda hoje nome e celular (ADR 007). O Pedro pediu cinco dados na ficha: nome, celular, **CPF**, **data de aniversário** e **endereço** (que começa pelo CEP), os três últimos **opcionais**. Finalidades declaradas: o aniversário serve a campanhas promocionais; o endereço, ao que o CEP trouxer (S08/S09); o CPF fica registrado agora e só será **obrigatório** na parte fiscal (outro caso, fora desta rodada).

**LGPD.** CPF, aniversário e endereço são dado pessoal. Princípios aplicáveis: finalidade e necessidade (por isso opcionais e só o que o CEP trouxer, nada de campos "por via das dúvidas"), segurança (RLS por empresa, o CPF não trafega inteiro na lista, nada disto entra em log nem na trilha de auditoria, que guarda só o id do cliente) e direito de eliminação (ver "Excluir" abaixo). O aviso de finalidade já existente (`aviso_lgpd_em`) continua sendo o registro de que o cliente foi informado; a tela (S09) deve citar os novos usos no texto do aviso.

## Decisão

1. **Colunas novas, todas `NULL`** em `clientes` (migração `20261202120000`, só expand, linhas atuais intactas): `cpf` (CHECK 11 dígitos), `nascimento date`, `cep` (CHECK 8 dígitos), `logradouro`, `numero`, `complemento`, `bairro`, `cidade` (texto, 1 a 100/20/60/60/60 caracteres depois do `btrim`) e `uf` (CHECK 2 letras maiúsculas). Endereço em **colunas**, não em JSON.
2. **CPF guardado como o celular (D-G2):** só dígitos, em texto, sem criptografia na aplicação; proteção por RLS forçada por empresa (ADR 002) e por `GRANT` de coluna (INSERT é da tabela, UPDATE por coluna; nenhum `DELETE` novo). O banco só confere o formato; o **dígito verificador** é validado em `packages/shared` (função pura `normalizarCpf`: aceita com ou sem máscara, recusa 11 dígitos iguais, devolve só dígitos).
3. **Aniversário:** `AAAA-MM-DD`; "não futuro" (em relação ao dia no fuso America/Sao_Paulo) e "a partir de 1900-01-01" são validados no Zod, porque um `CHECK` com `now()` é volátil e não é aceito pelo Postgres. O banco só garante que é uma data. **Consequência:** quem escreve direto no banco pode gravar data futura; a única porta de escrita do app é a API.
4. **UF:** as 27 siglas validadas no Zod (lista `UFS`); o banco confere só o formato.
5. **Contrato (D-G6):** `POST /clientes` e `PUT /clientes/:id` aceitam todos os campos como opcionais. Texto vazio vira `null`. Na **edição**, campo **ausente mantém** o valor e **`null` apaga**: a tela antiga, que só manda nome e celular, não apaga nada sem querer. Nome e celular seguem obrigatórios; só eles são obrigatórios no novo cadastro (os extras ficam recolhidos em "Mais dados", S09).
6. **Máscara na API (recomendado e adotado):** `GET /clientes` (lista, inclusive a de inativos) devolve `cpf` como `***.456.789-**` (`mascararCpf`, aplicada em `apps/api/src/clientes/clientes.ts`); `GET /clientes/:id`, `POST`/`PUT` e as rotas de aviso/inativar/reativar (um cliente só) devolvem o CPF completo, em 11 dígitos. Assim a lista, que é a rota mais chamada e fica em cache de tela, nunca trafega o CPF inteiro; a formatação `000.000.000-00` na ficha é da UI. A busca da lista continua por nome e celular (não por CPF).
7. **Excluir e inativar:** o ADR 007 trocou a anonimização por **inativar** (`ativo = false`, reversível, dados mantidos) e **excluir** (`DELETE` da linha, irreversível). Excluir apaga todos os campos novos junto com a linha; **não existe anonimização** nem a restrição `anonimizado_em`/`celular` do desenho inicial (a migração `20261113180000` a removeu). Portanto a regra "o pedido do cliente elimina o dado pessoal" já cobre os campos novos sem código extra, e há teste que o exercita. Inativar mantém CPF e endereço: é suspensão, não eliminação.
8. **Auditoria:** a edição de qualquer dado extra gera `cliente_editado` (só o id do cliente); os valores não vão para a trilha nem para log. Repetir os mesmos valores não grava nem audita.

## Alternativas descartadas

- **CPF cifrado na aplicação** (chave em variável de ambiente, `pgcrypto`/AES-GCM): protege contra vazamento só do banco, mas o celular, tão identificador quanto o CPF para a loja, não é cifrado; exige gestão e rotação de chave (rotação = migração de todos os CPFs), impede busca/ordenação e o CHECK de formato, e a decisão D-G2 foi tratar como o celular. A chave ficaria no mesmo servidor da API, então o ganho contra o atacante realista (acesso à aplicação) é pequeno. Reabrir se o cliente/jurídico exigir, ou na fase fiscal (NF-e precisa do CPF em claro de qualquer forma).
- **Endereço em JSON (`jsonb`)**: um campo só, sem migração para mudar a forma, mas perde CHECKs por campo, grants e tamanhos limitados, dificulta filtro/campanha por cidade ou UF e esconde o contrato do banco. Seis colunas pequenas e opcionais custam pouco e deixam o esquema auto-explicativo.
- **CPF único por empresa** (`UNIQUE (empresa_id, cpf)`): impediria o mesmo CPF em dois cadastros, mas o CPF é opcional (vários `NULL` conviveriam), o cadastro é manual e o erro mais provável é de digitação, que o dígito verificador já pega; um segundo cadastro legítimo (mesma pessoa, outro celular) viraria um 409 sem saída. A unicidade pode entrar depois, com ADR, quando o fiscal exigir.
- **Máscara só na UI**: a lista trafegaria o CPF inteiro de cada cliente (até 200 por página) para depois escondê-lo na tela; descartado.
- **Tabela separada `cliente_enderecos`** (vários endereços por cliente): fora do que foi pedido (um endereço, o do CEP). Se surgirem entrega e cobrança, migra-se com expand → migrate → contract.
- **Nascimento como `CHECK (nascimento <= current_date)`**: o Postgres exige expressão imutável em `CHECK`; `current_date` é estável, não imutável. Validação na API.

## Consequências

- Mais dado pessoal sob RLS forçada: a tabela continua sendo a única fronteira por empresa (teste de isolamento entre duas empresas cobre os campos novos).
- A migração é reversível (Down apaga as colunas e seus dados; só vale em ambiente sem dado real, OPS-11) e não exige janela: colunas `NULL` sem valor padrão não reescrevem a tabela.
- A UI (S09) e a rota de CEP (S08) dependem deste contrato; o web ainda não precisa mudar (os campos novos são aditivos nas respostas).
- O `Cliente` do contrato ganha 9 campos `nullable`: quem consome a lista deve tratar `cpf` como texto já mascarado, nunca como CPF válido.
- Fica pendente para o fiscal: obrigatoriedade do CPF, possível unicidade e possível cifra (decisões próprias, com ADR).
