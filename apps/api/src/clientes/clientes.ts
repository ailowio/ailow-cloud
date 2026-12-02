import {
  type ClienteFicha as Cliente,
  type ClienteEditar,
  type ClienteNovo,
  LIMITE_CLIENTES_NA_LISTA,
  type SITUACOES_CLIENTE,
  digitosDaBusca,
  mascararCpf,
} from '@ailow/shared';
import type pg from 'pg';
import { type Cursor, novoCursor } from '../paginacao.js';

// Dados de Clientes (S09/S09b, RF-CLI-01…05; D8; ADR 007). Toda consulta roda dentro de `withEmpresa`: a RLS isola a empresa.
// Nome e celular são dado pessoal: nunca entram em erro, log nem auditoria (a trilha guarda só o id).
export class ErroCliente extends Error {
  constructor(readonly codigo: 'celular_ja_cadastrado' | 'cliente_ja_inativo' | 'cliente_ja_ativo' | 'nao_encontrado') {
    super(codigo);
  }
}

// `nascimento` sai como texto AAAA-MM-DD (o driver converteria `date` para um instante no fuso do servidor).
const COLUNAS = `id, nome, celular, aviso_lgpd_em, ativo, criado_em, cpf, to_char(nascimento, 'YYYY-MM-DD') AS nascimento,
  cep, logradouro, numero, complemento, bairro, cidade, uf`;
const UNIQUE_VIOLATION = '23505';

// Dados extras (S07, ADR 021): CPF, aniversário e endereço. `null` = não informado.
const CAMPOS_EXTRAS = ['cpf', 'nascimento', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'] as const;
type Extras = Record<(typeof CAMPOS_EXTRAS)[number], string | null>;

interface Linha extends Extras {
  id: string;
  nome: string;
  celular: string;
  aviso_lgpd_em: Date | null;
  ativo: boolean;
  criado_em: Date;
}

// Na lista o CPF sai mascarado (D-G2): a máscara é aplicada aqui, na API, para o CPF inteiro nunca trafegar na lista.
const paraCliente = (l: Linha, mascararCpfDaLista = false): Cliente => ({
  id: l.id,
  nome: l.nome,
  celular: l.celular,
  aviso_lgpd_em: l.aviso_lgpd_em?.toISOString() ?? null,
  ativo: l.ativo,
  criado_em: l.criado_em.toISOString(),
  cpf: mascararCpfDaLista && l.cpf !== null ? mascararCpf(l.cpf) : l.cpf,
  nascimento: l.nascimento,
  cep: l.cep,
  logradouro: l.logradouro,
  numero: l.numero,
  complemento: l.complemento,
  bairro: l.bairro,
  cidade: l.cidade,
  uf: l.uf,
});

// Busca sem acento nem caixa, como a de produtos: o Postgres do v1 não traz a extensão `unaccent`.
const COM_ACENTO = 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç';
const SEM_ACENTO = 'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc';
const semAcento = (t: string) =>
  [...t].map((ch) => (COM_ACENTO.includes(ch) ? (SEM_ACENTO[COM_ACENTO.indexOf(ch)] as string) : ch)).join('');
// `%`, `_` e `\` valem como letras na busca, não como curinga do LIKE.
const comoTexto = (t: string) => t.replace(/[\\%_]/g, (m) => `\\${m}`);

const eRepetido = (err: unknown) => (err as { code?: string }).code === UNIQUE_VIOLATION;

export async function criarCliente(
  c: pg.PoolClient,
  ctx: { empresaId: string; autorId: string; agora: Date },
  novo: ClienteNovo,
): Promise<{ id: string }> {
  try {
    const r = await c.query(
      `INSERT INTO clientes (empresa_id, nome, celular, aviso_lgpd_em, criado_por, criado_em, ${CAMPOS_EXTRAS.join(', ')})
       VALUES ($1, $2, $3, $4, $5, $6, ${CAMPOS_EXTRAS.map((_, i) => `$${i + 7}`).join(', ')})
       RETURNING id`,
      [
        ctx.empresaId,
        novo.nome,
        novo.celular,
        novo.aviso_lgpd ? ctx.agora : null,
        ctx.autorId,
        ctx.agora,
        ...CAMPOS_EXTRAS.map((campo) => novo[campo] ?? null),
      ],
    );
    return { id: r.rows[0].id as string };
  } catch (err) {
    if (eRepetido(err)) throw new ErroCliente('celular_ja_cadastrado');
    throw err;
  }
}

/** RF-CLI-02: por pedaço do nome ou do celular. Por padrão só os ativos; os inativos ficam numa lista à parte. */
export async function listarClientes(
  c: pg.PoolClient,
  q: string | undefined,
  situacao: (typeof SITUACOES_CLIENTE)[number],
  depois: Cursor | null = null,
): Promise<{ clientes: Cliente[]; truncado: boolean; proximo: string | null }> {
  const busca = q?.trim() ?? '';
  const digitos = digitosDaBusca(busca);
  const porNome = `%${comoTexto(semAcento(busca).toLowerCase())}%`;
  const porCelular = digitos === '' ? null : `%${digitos}%`;
  // ADR 016: busca pelo índice de trigramas (ailow_busca) e página por cursor na ordem (nome normalizado, id).
  const r = await c.query(
    `SELECT ${COLUNAS}, ailow_busca(nome) AS chave_ordem
       FROM clientes
      WHERE ativo = $4
        AND ($1::text = ''
             OR ailow_busca(nome) LIKE $2 ESCAPE '\\'
             OR ($3::text IS NOT NULL AND celular LIKE $3))
        AND ($5::text IS NULL OR (ailow_busca(nome), id) > ($5::text, $6::uuid))
      ORDER BY ailow_busca(nome), id
      LIMIT ${LIMITE_CLIENTES_NA_LISTA + 1}`,
    [busca, porNome, porCelular, situacao === 'ativos', depois?.[0] ?? null, depois?.[1] ?? null],
  );
  const pagina = (r.rows as (Linha & { chave_ordem: string })[]).slice(0, LIMITE_CLIENTES_NA_LISTA);
  const truncado = r.rows.length > LIMITE_CLIENTES_NA_LISTA;
  const ultima = pagina[pagina.length - 1];
  return {
    clientes: pagina.map((l) => paraCliente(l, true)),
    truncado,
    proximo: truncado && ultima ? novoCursor([ultima.chave_ordem, ultima.id]) : null,
  };
}

/** Celular já normalizado. Trava a linha até o fim da transação (a venda decide em cima dela). */
export async function buscarPorCelular(
  c: pg.PoolClient,
  celular: string,
): Promise<{ id: string; nome: string; ativo: boolean } | null> {
  const r = await c.query('SELECT id, nome, ativo FROM clientes WHERE celular = $1 FOR UPDATE', [celular]);
  return (r.rows[0] as { id: string; nome: string; ativo: boolean } | undefined) ?? null;
}

/** Nomes e celulares de uma lista de ids (a Vendas não lê a tabela). Quem foi apagado simplesmente não volta. */
export async function resumoDosClientes(
  c: pg.PoolClient,
  ids: string[],
): Promise<Map<string, { nome: string; celular: string }>> {
  if (ids.length === 0) return new Map();
  const r = await c.query('SELECT id, nome, celular FROM clientes WHERE id = ANY($1::uuid[])', [ids]);
  return new Map(r.rows.map((row) => [row.id as string, { nome: row.nome as string, celular: row.celular as string }]));
}

export async function buscarCliente(c: pg.PoolClient, id: string): Promise<Cliente | null> {
  const r = await c.query(`SELECT ${COLUNAS} FROM clientes WHERE id = $1`, [id]);
  return r.rows[0] ? paraCliente(r.rows[0] as Linha) : null;
}

/** Trava a linha até o fim da transação, para decidir (aviso já dado? já inativo?) sem corrida. */
async function travar(c: pg.PoolClient, id: string): Promise<Linha> {
  const r = await c.query(`SELECT ${COLUNAS} FROM clientes WHERE id = $1 FOR UPDATE`, [id]);
  if (!r.rows[0]) throw new ErroCliente('nao_encontrado');
  return r.rows[0] as Linha;
}

/** RF-CLI-04: registra a data do aviso de finalidade. Repetir mantém a data do primeiro aviso (evidência). */
export async function registrarAviso(c: pg.PoolClient, id: string, agora: Date): Promise<{ cliente: Cliente; mudou: boolean }> {
  const atual = await travar(c, id);
  if (atual.aviso_lgpd_em) return { cliente: paraCliente(atual), mudou: false };
  const r = await c.query(`UPDATE clientes SET aviso_lgpd_em = $2 WHERE id = $1 RETURNING ${COLUNAS}`, [id, agora]);
  return { cliente: paraCliente(r.rows[0] as Linha), mudou: true };
}

/**
 * RF-CLI-05: corrige nome, celular e os dados extras (campo ausente mantém, `null` apaga). Sem mudança real não grava
 * nada (e a rota não gera auditoria).
 */
export async function editarCliente(
  c: pg.PoolClient,
  id: string,
  novo: ClienteEditar,
): Promise<{ cliente: Cliente; mudou: boolean }> {
  const atual = await travar(c, id);
  const extras = CAMPOS_EXTRAS.map((campo) => (novo[campo] === undefined ? atual[campo] : novo[campo]));
  const igual =
    atual.nome === novo.nome && atual.celular === novo.celular && CAMPOS_EXTRAS.every((campo, i) => atual[campo] === extras[i]);
  if (igual) return { cliente: paraCliente(atual), mudou: false };
  try {
    const atribuicoes = CAMPOS_EXTRAS.map((campo, i) => `${campo} = $${i + 4}`).join(', ');
    const r = await c.query(`UPDATE clientes SET nome = $2, celular = $3, ${atribuicoes} WHERE id = $1 RETURNING ${COLUNAS}`, [
      id,
      novo.nome,
      novo.celular,
      ...extras,
    ]);
    return { cliente: paraCliente(r.rows[0] as Linha), mudou: true };
  } catch (err) {
    if (eRepetido(err)) throw new ErroCliente('celular_ja_cadastrado');
    throw err;
  }
}

/** RF-CLI-04: inativar (`ativo = false`) some da busca padrão e é reversível; o número continua reservado. */
export async function mudarSituacao(c: pg.PoolClient, id: string, ativo: boolean): Promise<Cliente> {
  const atual = await travar(c, id);
  if (atual.ativo === ativo) throw new ErroCliente(ativo ? 'cliente_ja_ativo' : 'cliente_ja_inativo');
  const r = await c.query(`UPDATE clientes SET ativo = $2 WHERE id = $1 RETURNING ${COLUNAS}`, [id, ativo]);
  return paraCliente(r.rows[0] as Linha);
}

/** RF-CLI-04: excluir de verdade (pedido do cliente). Apaga a linha e libera o número; irreversível. */
export async function excluirCliente(c: pg.PoolClient, id: string): Promise<void> {
  const r = await c.query('DELETE FROM clientes WHERE id = $1', [id]);
  if (r.rowCount === 0) throw new ErroCliente('nao_encontrado');
}
