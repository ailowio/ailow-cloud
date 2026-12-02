import {
  type AlertaEstoque,
  type Movimento,
  type Perfil,
  type Produto,
  type ProdutoEditar,
  type ProdutoNovo,
  type Sku,
  type SkuEixoValor,
  LIMITE_SUGESTOES_VENDA,
  atribuirCodigosDeCor,
  chaveCor,
  compararTamanhos,
  faixaDePreco,
  montarCodigoSku,
  NUMERO_MAXIMO_PRODUTO,
} from '@ailow/shared';
import type pg from 'pg';
import { type Cursor, novoCursor } from '../paginacao.js';
import { type ContextoEstoque, registrarMovimento } from './estoque.js';
import type { DadosEtiqueta } from './etiquetas.js';
import { semearEixosSistemaSeVazio } from './eixos-grade.js';

// Cadastro, consulta e alertas de Produtos (S07). Só este módulo (src/produtos/) toca as tabelas `produtos`, `skus`
// e `movimentos_estoque` (ADR 006). Recebem o cliente da transação do chamador (`withEmpresa`), que já traz a RLS.

export type CodigoErroProduto =
  | 'categoria_invalida'
  | 'atributos_invalidos'
  | 'limite_de_produtos'
  | 'eixos_invalidos';

export class ErroProduto extends Error {
  constructor(readonly codigo: CodigoErroProduto) {
    super(codigo);
    this.name = 'ErroProduto';
  }
}

export const LIMITE_PRODUTOS_NA_LISTA = 200;
export const LIMITE_ALERTAS_NA_LISTA = 50;
export const LIMITE_MOVIMENTOS = 50;

/**
 * RF-PRO-01/02: cria o produto, os seus SKUs (código curto PPPP-TT-CCC) e o estoque inicial, tudo na transação do
 * chamador. O número do produto é sequencial por empresa; a trava de aviso (advisory lock) faz duas criações
 * simultâneas receberem números diferentes, sem buraco.
 */
export async function criarProduto(
  c: pg.PoolClient,
  ctx: ContextoEstoque,
  p: ProdutoNovo,
): Promise<{ id: string; numero: number; skus: { id: string; codigo: string }[] }> {
  // A categoria tem de ser de PRODUTO, ativa e da empresa (a RLS esconde as demais).
  const cat = await c.query("SELECT atributos FROM categorias WHERE id = $1 AND tipo = 'produto' AND ativa", [p.categoria_id]);
  if (cat.rowCount !== 1) throw new ErroProduto('categoria_invalida');

  // O produto guarda a grafia da categoria ("Bojo"), não a digitada ("bojo").
  const daCategoria = new Map((cat.rows[0].atributos as string[]).map((a) => [a.toLowerCase(), a]));
  const atributos = p.atributos.map((a) => daCategoria.get(a.toLowerCase()));
  if (atributos.some((a) => a === undefined)) throw new ErroProduto('atributos_invalidos');

  await semearEixosSistemaSeVazio(c, ctx.empresaId, ctx.agora);
  const eixosCat = await c.query<{ eixo_id: string; slug: string; nome: string; seq: number }>(
    `SELECT ce.eixo_id, e.slug, e.nome, ce.seq
       FROM categoria_eixos ce
       JOIN eixos_grade e ON e.id = ce.eixo_id
      WHERE ce.categoria_id = $1
      ORDER BY ce.seq`,
    [p.categoria_id],
  );
  const eixosExtras = eixosCat.rows.filter((e) => e.slug !== 'tamanho' && e.slug !== 'cor');
  const eixoTamanho = eixosCat.rows.find((e) => e.slug === 'tamanho');
  const eixoCor = eixosCat.rows.find((e) => e.slug === 'cor');

  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`produtos:${ctx.empresaId}`]);
  const proximo = await c.query('SELECT coalesce(max(numero), 0) + 1 AS numero FROM produtos');
  const numero = Number(proximo.rows[0].numero);
  if (numero > NUMERO_MAXIMO_PRODUTO) throw new ErroProduto('limite_de_produtos');

  const criado = await c.query(
    `INSERT INTO produtos
       (empresa_id, numero, nome, categoria_id, porte, atributos, fornecedor, custo_centavos, preco_centavos, criado_por, criado_em)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id`,
    [
      ctx.empresaId,
      numero,
      p.nome,
      p.categoria_id,
      p.porte ?? null,
      atributos,
      p.fornecedor,
      p.custo_centavos,
      p.preco_centavos,
      ctx.autorId,
      ctx.agora,
    ],
  );
  const produtoId = criado.rows[0].id as string;

  // A mesma cor tem o mesmo código (e a mesma grafia) em todos os tamanhos do produto.
  const codigosDeCor = atribuirCodigosDeCor(p.skus.map((s) => s.cor));
  const grafia = new Map<string, string>();
  for (const s of p.skus) if (!grafia.has(chaveCor(s.cor))) grafia.set(chaveCor(s.cor), s.cor);

  // Compat: o assistente ainda pode mandar cor/tamanho novos; grava o valor na biblioteca se faltar.
  const garantirValor = async (eixoId: string, nome: string, amostra: string | null = null): Promise<string> => {
    const r = await c.query(
      `SELECT id FROM valores_eixo WHERE eixo_id = $1 AND lower(btrim(nome)) = lower(btrim($2))`,
      [eixoId, nome],
    );
    if (r.rowCount === 1) return r.rows[0].id as string;
    try {
      const ins = await c.query(
        `INSERT INTO valores_eixo (empresa_id, eixo_id, nome, amostra, criado_em)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [ctx.empresaId, eixoId, nome, amostra, ctx.agora],
      );
      return ins.rows[0].id as string;
    } catch (err) {
      if ((err as { code?: string }).code !== '23505') throw err;
      const deNovo = await c.query(
        `SELECT id FROM valores_eixo WHERE eixo_id = $1 AND lower(btrim(nome)) = lower(btrim($2))`,
        [eixoId, nome],
      );
      if (deNovo.rowCount !== 1) throw new ErroProduto('eixos_invalidos');
      return deNovo.rows[0].id as string;
    }
  };

  const skus: { id: string; codigo: string }[] = [];
  for (const s of p.skus) {
    const extras = s.extras ?? [];
    if (extras.length !== eixosExtras.length) throw new ErroProduto('eixos_invalidos');
    const porSlug = new Map(extras.map((e) => [e.slug, e.valor]));
    const sufixos: string[] = [];
    const valorIdsExtras: { eixo_id: string; valor_id: string }[] = [];
    for (const eixo of eixosExtras) {
      const valor = porSlug.get(eixo.slug);
      if (!valor) throw new ErroProduto('eixos_invalidos');
      // PR14a: o extra referencia o valor pelo código ("SLI") ou pelo nome; o sufixo do QR é o código, se houver.
      const achado = await c.query(
        `SELECT id, codigo FROM valores_eixo
          WHERE eixo_id = $1 AND (codigo = upper($2) OR lower(btrim(nome)) = lower(btrim($2)))
          ORDER BY (codigo = upper($2)) DESC NULLS LAST LIMIT 1`,
        [eixo.eixo_id, valor],
      );
      const valorId = achado.rowCount === 1 ? (achado.rows[0].id as string) : await garantirValor(eixo.eixo_id, valor);
      sufixos.push(((achado.rows[0]?.codigo as string | null | undefined) ?? valor).toUpperCase());
      valorIdsExtras.push({ eixo_id: eixo.eixo_id, valor_id: valorId });
    }

    const chave = chaveCor(s.cor);
    const corCodigo = codigosDeCor.get(chave) as string;
    const codigo = montarCodigoSku(numero, s.tamanho, corCodigo, sufixos);
    const sku = await c.query(
      `INSERT INTO skus (empresa_id, produto_id, tamanho, cor, cor_codigo, codigo, estoque, estoque_minimo, criado_em, custo_centavos)
       VALUES ($1, $2, $3, $4, $5, $6, 0, $7, $8, $9)
       RETURNING id`,
      [ctx.empresaId, produtoId, s.tamanho, grafia.get(chave), corCodigo, codigo, s.estoque_minimo, ctx.agora, s.custo_centavos ?? null],
    );
    const skuId = sku.rows[0].id as string;

    if (eixoTamanho) {
      const valorId = await garantirValor(eixoTamanho.eixo_id, s.tamanho);
      await c.query(
        `INSERT INTO sku_valores (empresa_id, sku_id, eixo_id, valor_id) VALUES ($1, $2, $3, $4)`,
        [ctx.empresaId, skuId, eixoTamanho.eixo_id, valorId],
      );
    }
    if (eixoCor) {
      const valorId = await garantirValor(eixoCor.eixo_id, grafia.get(chave) as string);
      await c.query(
        `INSERT INTO sku_valores (empresa_id, sku_id, eixo_id, valor_id) VALUES ($1, $2, $3, $4)`,
        [ctx.empresaId, skuId, eixoCor.eixo_id, valorId],
      );
    }
    for (const v of valorIdsExtras) {
      await c.query(
        `INSERT INTO sku_valores (empresa_id, sku_id, eixo_id, valor_id) VALUES ($1, $2, $3, $4)`,
        [ctx.empresaId, skuId, v.eixo_id, v.valor_id],
      );
    }

    if (s.estoque_inicial > 0) {
      await registrarMovimento(c, ctx, { skuId, tipo: 'inicial', quantidade: s.estoque_inicial, motivo: 'Estoque inicial' });
    }
    skus.push({ id: skuId, codigo });
  }
  return { id: produtoId, numero, skus };
}

/**
 * S09: edita o modelo do produto (a grade, o número e os códigos dos SKUs não mudam). Devolve false se o produto não
 * existe, é de outra empresa (a RLS esconde) ou está arquivado. Mesmas conferências de categoria e atributos do cadastro.
 */
export async function editarProduto(c: pg.PoolClient, id: string, p: ProdutoEditar): Promise<boolean> {
  const atual = await c.query('SELECT 1 FROM produtos WHERE id = $1 AND ativo FOR UPDATE', [id]);
  if (atual.rowCount !== 1) return false;

  const cat = await c.query("SELECT atributos FROM categorias WHERE id = $1 AND tipo = 'produto' AND ativa", [p.categoria_id]);
  if (cat.rowCount !== 1) throw new ErroProduto('categoria_invalida');
  const daCategoria = new Map((cat.rows[0].atributos as string[]).map((a) => [a.toLowerCase(), a]));
  const atributos = p.atributos.map((a) => daCategoria.get(a.toLowerCase()));
  if (atributos.some((a) => a === undefined)) throw new ErroProduto('atributos_invalidos');

  await c.query(
    `UPDATE produtos
        SET nome = $2, categoria_id = $3, porte = CASE WHEN $9::boolean THEN $4 ELSE porte END, atributos = $5,
            fornecedor = $6, custo_centavos = $7, preco_centavos = $8
      WHERE id = $1`,
    // ADR 020: porte ausente = mantém; null = limpa; valor = troca.
    [id, p.nome, p.categoria_id, p.porte ?? null, atributos, p.fornecedor, p.custo_centavos, p.preco_centavos, p.porte !== undefined],
  );
  return true;
}

/**
 * ADR 020 (D-P2): define (ou limpa, com null) o custo próprio de uma variação. Devolve o id do produto, ou null se o SKU
 * não existe, é de outra empresa (a RLS esconde) ou o produto está arquivado.
 */
export async function editarCustoDoSku(c: pg.PoolClient, skuId: string, custoCentavos: number | null): Promise<string | null> {
  const r = await c.query(
    `UPDATE skus s SET custo_centavos = $2
       FROM produtos p
      WHERE s.id = $1 AND p.empresa_id = s.empresa_id AND p.id = s.produto_id AND p.ativo
      RETURNING s.produto_id`,
    [skuId, custoCentavos],
  );
  return r.rowCount === 1 ? (r.rows[0].produto_id as string) : null;
}

/**
 * S09: arquivar = `ativo = false`. Some da lista, da busca da venda e das etiquetas; SKUs, saldo e movimentos ficam
 * (nada é apagado). 'nao_encontrado' = não existe ou é de outra empresa; 'ja_arquivado' = já estava arquivado.
 */
export async function arquivarProduto(c: pg.PoolClient, id: string): Promise<'arquivado' | 'nao_encontrado' | 'ja_arquivado'> {
  const r = await c.query('SELECT ativo FROM produtos WHERE id = $1 FOR UPDATE', [id]);
  if (r.rowCount !== 1) return 'nao_encontrado';
  if (r.rows[0].ativo === false) return 'ja_arquivado';
  await c.query('UPDATE produtos SET ativo = false WHERE id = $1', [id]);
  return 'arquivado';
}

// --------------------------------------------------------------------------- consulta (RF-PRO-03, RF-PRO-07)

// Letras com acento -> sem acento, maiúsculas e minúsculas, para a busca não depender do locale do banco.
const COM_ACENTO = 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç';
const SEM_ACENTO = 'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc';

const semAcento = (t: string) =>
  [...t].map((ch) => (COM_ACENTO.includes(ch) ? (SEM_ACENTO[COM_ACENTO.indexOf(ch)] as string) : ch)).join('');

// % _ \ viram texto comum no LIKE.
const comoTexto = (t: string) => t.replace(/[\\%_]/g, (m) => `\\${m}`);

// RF-PRO-07: o custo e o fornecedor nunca são nem SELECIONADOS para o Vendedor (a resposta também os descarta).
const COLUNAS_PRODUTO_BASE = `p.id, p.numero, p.nome, p.categoria_id, c.nome AS categoria_nome, p.porte, p.atributos,
  p.preco_centavos, p.ativo`;
const COLUNAS_PRODUTO_DONO = `${COLUNAS_PRODUTO_BASE}, p.custo_centavos, p.fornecedor`;
const COLUNAS_SKU_BASE = 's.id, s.produto_id, s.codigo, s.tamanho, s.cor, s.estoque';
// ADR 020: custo próprio do SKU (null = herda) e o efetivo = COALESCE(sku, produto). Só o Dono (RF-PRO-07).
const COLUNAS_SKU_DONO = `${COLUNAS_SKU_BASE}, s.estoque_minimo, s.custo_centavos,
  coalesce(s.custo_centavos, (SELECT pc.custo_centavos FROM produtos pc WHERE pc.id = s.produto_id)) AS custo_efetivo_centavos`;

/**
 * S13b · H1: valores de eixo de cada SKU (ADR 019/020), numa consulta só para todos os ids (sem N+1). Só leitura de
 * `sku_valores`; a RLS da transação do chamador já isola a empresa. A ordem é a da categoria do produto
 * (`categoria_eixos.seq`); um eixo que saiu da categoria depois fica por último. SKU sem valores (legado) não aparece
 * no mapa: o contrato deixa `eixos` ausente e o cliente cai em tamanho/cor das colunas. Não é dado de custo: vale para
 * o Vendedor também (RF-PRO-07).
 */
async function eixosDosSkus(c: pg.PoolClient, skuIds: string[]): Promise<Map<string, SkuEixoValor[]>> {
  const porSku = new Map<string, SkuEixoValor[]>();
  if (skuIds.length === 0) return porSku;
  const r = await c.query(
    `SELECT sv.sku_id, e.slug, e.nome AS eixo_nome, v.nome AS valor
       FROM sku_valores sv
       JOIN skus s ON s.id = sv.sku_id
       JOIN produtos p ON p.id = s.produto_id
       JOIN eixos_grade e ON e.id = sv.eixo_id
       JOIN valores_eixo v ON v.id = sv.valor_id
       LEFT JOIN categoria_eixos ce ON ce.categoria_id = p.categoria_id AND ce.eixo_id = sv.eixo_id
      WHERE sv.sku_id = ANY($1::uuid[])
      ORDER BY sv.sku_id, ce.seq NULLS LAST, e.slug`,
    [skuIds],
  );
  for (const x of r.rows as { sku_id: string; slug: string; eixo_nome: string; valor: string }[]) {
    const lista = porSku.get(x.sku_id) ?? [];
    lista.push({ slug: x.slug, nome: x.eixo_nome, valor: x.valor });
    porSku.set(x.sku_id, lista);
  }
  return porSku;
}

/** Acrescenta `eixos` aos SKUs que têm valores de eixo (os legados ficam como estão). */
function comEixos(skus: Sku[], eixos: Map<string, SkuEixoValor[]>): Sku[] {
  return skus.map((s) => {
    const e = eixos.get(s.id);
    return e ? { ...s, eixos: e } : s;
  });
}

/**
 * Lista os produtos ativos, com os SKUs. `q` busca por nome (sem acento nem caixa), por código do SKU e por preço
 * ("89,90" exato; "89" a faixa de R$ 89,00 a R$ 89,99). O Vendedor recebe produto, preço e estoque, sem custo.
 */
export async function listarProdutos(
  c: pg.PoolClient,
  perfil: Perfil,
  q: string | undefined,
  depois: Cursor | null = null,
  filtros: { categoriaId?: string | undefined; cor?: string | undefined } = {},
): Promise<{ produtos: Produto[]; truncado: boolean; proximo: string | null }> {
  const dono = perfil === 'dono';
  // P01: cor = a mesma chave de chaveCor() (sem acento, minúscula, espaços colapsados), comparada no SKU.
  const corChave = filtros.cor === undefined ? null : chaveCor(filtros.cor);
  const busca = q?.trim() ?? '';
  const preco = busca === '' ? null : faixaDePreco(busca);
  const porNome = `%${comoTexto(semAcento(busca).toLowerCase())}%`;
  const porCodigo = `%${comoTexto(busca.toUpperCase())}%`;

  // ADR 016: busca pelo índice de trigramas (ailow_busca) e página por cursor na ordem (lower(nome), numero).
  const produtos = await c.query(
    `SELECT ${dono ? COLUNAS_PRODUTO_DONO : COLUNAS_PRODUTO_BASE}, lower(p.nome) AS chave_ordem
       FROM produtos p
       JOIN categorias c ON c.empresa_id = p.empresa_id AND c.id = p.categoria_id
      WHERE p.ativo
        AND ($1::text = ''
             OR ailow_busca(p.nome) LIKE $2 ESCAPE '\\'
             OR EXISTS (SELECT 1 FROM skus k WHERE k.produto_id = p.id AND k.codigo LIKE $3 ESCAPE '\\')
             OR ($4::int IS NOT NULL AND p.preco_centavos BETWEEN $4::int AND $5::int))
        AND ($6::text IS NULL OR (lower(p.nome), p.numero) > ($6::text, $7::int))
        AND ($8::uuid IS NULL OR p.categoria_id = $8::uuid)
        AND ($9::text IS NULL
             OR EXISTS (SELECT 1 FROM skus kc WHERE kc.produto_id = p.id
                           AND btrim(regexp_replace(ailow_busca(kc.cor), '\\s+', ' ', 'g')) = $9::text))
      ORDER BY lower(p.nome), p.numero
      LIMIT ${LIMITE_PRODUTOS_NA_LISTA + 1}`,
    [
      busca,
      porNome,
      porCodigo,
      preco?.min ?? null,
      preco?.max ?? null,
      depois?.[0] ?? null,
      depois?.[1] ?? null,
      filtros.categoriaId ?? null,
      corChave,
    ],
  );
  const truncado = produtos.rowCount !== null && produtos.rowCount > LIMITE_PRODUTOS_NA_LISTA;
  const pagina = produtos.rows.slice(0, LIMITE_PRODUTOS_NA_LISTA);
  if (pagina.length === 0) return { produtos: [], truncado: false, proximo: null };
  const ultima = pagina[pagina.length - 1] as { chave_ordem: string; numero: number };
  const proximo = truncado ? novoCursor([ultima.chave_ordem, ultima.numero]) : null;
  const linhas = pagina.map(({ chave_ordem: _chave, ...resto }) => resto);

  const skus = await c.query(
    `SELECT ${dono ? COLUNAS_SKU_DONO : COLUNAS_SKU_BASE} FROM skus s WHERE s.produto_id = ANY($1::uuid[])`,
    [linhas.map((l) => l.id)],
  );
  const eixos = await eixosDosSkus(
    c,
    skus.rows.map((r) => r.id as string),
  );
  const porProduto = new Map<string, Sku[]>();
  for (const r of skus.rows) {
    const { produto_id, ...resto } = r as Sku & { produto_id: string };
    const [sku] = comEixos([resto], eixos) as [Sku];
    porProduto.set(produto_id, [...(porProduto.get(produto_id) ?? []), sku]);
  }
  const ordenar = (a: Sku, b: Sku) => compararTamanhos(a.tamanho, b.tamanho) || a.cor.localeCompare(b.cor);
  return {
    produtos: linhas.map((l) => ({ ...(l as Produto), skus: (porProduto.get(l.id) ?? []).sort(ordenar) })),
    truncado,
    proximo,
  };
}

/** RF-PRO-05: SKUs com saldo ESTRITAMENTE abaixo do mínimo (mínimo 0 = sem aviso). Os mais críticos primeiro. */
export async function alertasDeEstoque(c: pg.PoolClient): Promise<{ total: number; itens: AlertaEstoque[] }> {
  const r = await c.query(
    `SELECT s.id AS sku_id, s.codigo, p.nome AS produto, s.tamanho, s.cor, s.estoque, s.estoque_minimo,
            count(*) OVER () AS total
       FROM skus s
       JOIN produtos p ON p.empresa_id = s.empresa_id AND p.id = s.produto_id
      WHERE s.estoque < s.estoque_minimo AND p.ativo
      ORDER BY (s.estoque_minimo - s.estoque) DESC, lower(p.nome), s.codigo
      LIMIT ${LIMITE_ALERTAS_NA_LISTA}`,
  );
  return {
    total: r.rows.length === 0 ? 0 : Number(r.rows[0].total),
    itens: r.rows.map(({ total: _total, ...item }) => item as AlertaEstoque),
  };
}

/**
 * RF-PRO-06: o que vai impresso na etiqueta de cada SKU (de produto ativo). Nunca seleciona custo nem fornecedor
 * (RF-PRO-07). Devolve null se algum id não existir, for de outra empresa (a RLS esconde) ou de produto inativo.
 */
export async function dadosDasEtiquetas(c: pg.PoolClient, skuIds: string[]): Promise<Map<string, DadosEtiqueta> | null> {
  const r = await c.query(
    `SELECT s.id, s.codigo, p.nome, s.tamanho, s.cor, p.preco_centavos
       FROM skus s
       JOIN produtos p ON p.empresa_id = s.empresa_id AND p.id = s.produto_id
      WHERE s.id = ANY($1::uuid[]) AND p.ativo`,
    [skuIds],
  );
  if (r.rowCount !== new Set(skuIds).size) return null;
  return new Map(r.rows.map(({ id, ...dados }) => [id as string, dados as DadosEtiqueta]));
}

/** Histórico do SKU, do mais recente ao mais antigo. Devolve null se o SKU não existe (ou é de outra empresa). */
export async function movimentosDoSku(c: pg.PoolClient, skuId: string): Promise<Movimento[] | null> {
  const existe = await c.query('SELECT 1 FROM skus WHERE id = $1', [skuId]);
  if (existe.rowCount !== 1) return null;
  const r = await c.query(
    // Venda nova grava só "Venda" (o número é alocado por último, ADR 009): "Venda N" é composto na leitura.
    `SELECT m.id, m.tipo, m.quantidade, m.saldo_apos, m.origem_id, u.nome AS autor_nome, m.criado_em,
            CASE WHEN m.tipo = 'venda' AND m.motivo = 'Venda'
                 THEN coalesce('Venda ' || (SELECT v.numero FROM vendas v WHERE v.id = m.origem_id), m.motivo)
                 ELSE m.motivo END AS motivo
       FROM movimentos_estoque m
       JOIN usuarios u ON u.empresa_id = m.empresa_id AND u.id = m.autor_id
      WHERE m.sku_id = $1
      ORDER BY m.seq DESC
      LIMIT ${LIMITE_MOVIMENTOS}`,
    [skuId],
  );
  return r.rows.map((m) => ({ ...m, criado_em: (m.criado_em as Date).toISOString() })) as Movimento[];
}

export interface SkuParaVenda {
  id: string;
  codigo: string;
  nome: string;
  tamanho: string;
  cor: string;
  preco_centavos: number;
  estoque: number;
  categoria_nome: string;
}

const SQL_SKU_VENDA = `SELECT s.id, s.codigo, p.nome, s.tamanho, s.cor, p.preco_centavos, s.estoque, c.nome AS categoria_nome
     FROM skus s
     JOIN produtos p ON p.empresa_id = s.empresa_id AND p.id = s.produto_id
     JOIN categorias c ON c.empresa_id = p.empresa_id AND c.id = p.categoria_id`;

/** Scanner e busca da venda: uma peça pelo código, sem custo (RF-VEN-02, RF-PRO-07). null = não existe ou produto inativo. */
export async function buscarSkuPorCodigo(c: pg.PoolClient, codigo: string): Promise<SkuParaVenda | null> {
  const r = await c.query(`${SQL_SKU_VENDA} WHERE s.codigo = upper(btrim($1)) AND p.ativo`, [codigo]);
  return (r.rows[0] as SkuParaVenda | undefined) ?? null;
}

/**
 * Até LIMITE_SUGESTOES_VENDA peças com estoque para a montagem (busca vazia).
 * Cascata: mais vendidas (vendas finalizadas) → produtos mais recentes → alfabético.
 * Cada produto na resposta traz só o(s) SKU(s) sugerido(s).
 */
export async function sugestoesParaVenda(c: pg.PoolClient, perfil: Perfil): Promise<{ produtos: Produto[] }> {
  const dono = perfil === 'dono';
  const limite = LIMITE_SUGESTOES_VENDA;
  const escolhidos: string[] = [];

  const maisVendidos = await c.query(
    `SELECT s.id
       FROM itens_venda iv
       JOIN vendas v ON v.empresa_id = iv.empresa_id AND v.id = iv.venda_id AND v.status = 'finalizada'
       JOIN skus s ON s.empresa_id = iv.empresa_id AND s.id = iv.sku_id AND s.estoque > 0
       JOIN produtos p ON p.empresa_id = s.empresa_id AND p.id = s.produto_id AND p.ativo
      GROUP BY s.id
      ORDER BY sum(iv.quantidade) DESC, s.id
      LIMIT $1`,
    [limite],
  );
  for (const r of maisVendidos.rows) escolhidos.push(r.id as string);

  if (escolhidos.length < limite) {
    const recentes = await c.query(
      `SELECT s.id
         FROM skus s
         JOIN produtos p ON p.empresa_id = s.empresa_id AND p.id = s.produto_id AND p.ativo
        WHERE s.estoque > 0
          AND NOT (s.id = ANY($1::uuid[]))
        ORDER BY p.criado_em DESC, s.id
        LIMIT $2`,
      [escolhidos, limite - escolhidos.length],
    );
    for (const r of recentes.rows) escolhidos.push(r.id as string);
  }

  if (escolhidos.length < limite) {
    const alfa = await c.query(
      `SELECT s.id
         FROM skus s
         JOIN produtos p ON p.empresa_id = s.empresa_id AND p.id = s.produto_id AND p.ativo
        WHERE s.estoque > 0
          AND NOT (s.id = ANY($1::uuid[]))
        ORDER BY lower(p.nome), p.numero, s.id
        LIMIT $2`,
      [escolhidos, limite - escolhidos.length],
    );
    for (const r of alfa.rows) escolhidos.push(r.id as string);
  }

  if (escolhidos.length === 0) return { produtos: [] };

  const produtos = await c.query(
    `SELECT ${dono ? COLUNAS_PRODUTO_DONO : COLUNAS_PRODUTO_BASE}, s.id AS sku_escolhido
       FROM skus s
       JOIN produtos p ON p.empresa_id = s.empresa_id AND p.id = s.produto_id
       JOIN categorias c ON c.empresa_id = p.empresa_id AND c.id = p.categoria_id
      WHERE s.id = ANY($1::uuid[])`,
    [escolhidos],
  );
  const skus = await c.query(`SELECT ${dono ? COLUNAS_SKU_DONO : COLUNAS_SKU_BASE} FROM skus s WHERE s.id = ANY($1::uuid[])`, [
    escolhidos,
  ]);
  const eixosSugeridos = await eixosDosSkus(c, escolhidos);
  const skuPorId = new Map(comEixos(skus.rows as Sku[], eixosSugeridos).map((s) => [s.id, s]));
  const ordem = new Map(escolhidos.map((id, i) => [id, i]));
  const porProduto = new Map<string, { produto: Omit<Produto, 'skus'>; skus: Sku[] }>();

  for (const row of produtos.rows as Array<Produto & { sku_escolhido: string }>) {
    const { sku_escolhido, ...resto } = row;
    const sku = skuPorId.get(sku_escolhido);
    if (!sku) continue;
    const atual = porProduto.get(resto.id);
    if (atual) atual.skus.push(sku);
    else porProduto.set(resto.id, { produto: resto, skus: [sku] });
  }

  const lista = [...porProduto.values()]
    .map(({ produto, skus: ss }) => ({
      ...produto,
      skus: ss.sort((a, b) => (ordem.get(a.id) ?? 0) - (ordem.get(b.id) ?? 0)),
    }))
    .sort((a, b) => (ordem.get(a.skus[0]?.id ?? '') ?? 0) - (ordem.get(b.skus[0]?.id ?? '') ?? 0));

  return { produtos: lista };
}

/**
 * Trava os SKUs na ordem do id (evita deadlock) e devolve preço e saldo para a finalização.
 * null se algum id não existe, é de outra empresa ou o produto está inativo.
 */
export async function travarSkusParaVenda(c: pg.PoolClient, skuIds: string[]): Promise<SkuParaVenda[] | null> {
  const r = await c.query(`${SQL_SKU_VENDA} WHERE s.id = ANY($1::uuid[]) AND p.ativo ORDER BY s.id FOR UPDATE OF s`, [skuIds]);
  if (r.rowCount !== skuIds.length) return null;
  return r.rows as SkuParaVenda[];
}
