import {
  type DespesaEntrada,
  SEM_CATEGORIA,
  contasAPagarResponseSchema,
  contasAReceberQuerySchema,
  contasAReceberResponseSchema,
  despesaEntradaSchema,
  receitaEntradaSchema,
  erroSchema,
  estornarEntradaSchema,
  extratoQuerySchema,
  extratoResponseSchema,
  idCriadoSchema,
  type Lancamento,
  estornoVendaResponseSchema,
  lancamentoIdParamsSchema,
  origemContaSchema,
  type OrigemConta,
  origemIdParamsSchema,
  pagarEntradaSchema,
  relatorioQuerySchema,
  relatorioSchema,
  type SituacaoConta,
} from '@ailow/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type pg from 'pg';
import { type Deps, naoEncontrado, registrarEvento, semConteudo } from '../acesso/comum.js';
import { type Guardas, sessaoDe } from '../acesso/guardas.js';
import { nomeDaCategoriaFinanceira } from '../configuracoes/categorias.js';
import { withEmpresa } from '../db.js';
import {
  ErroFinanceiro,
  FUSO,
  estornarLancamento,
  estornarOrigem,
  pagarLancamento,
  registrarLancamento,
} from './lancamentos.js';

const sessaoCookie = [{ sessao: [] }];
// Teto de linhas por resposta: uma loja pequena fica longe disso (sem paginação no v1).
const LIMITE_LINHAS = 500;

// Colunas devolvidas ao cliente. `vencimento::text` evita o `pg` converter `date` para Date no fuso do servidor.
// A venda grava só "Venda" (o número é alocado por último, ADR 009): "Venda N" é composto na leitura.
const COLUNAS = `id, tipo, origem_tipo, origem_id,
  CASE WHEN descricao = 'Venda'
       THEN coalesce('Venda ' || (
              SELECT v.numero FROM vendas v
               WHERE v.id = CASE WHEN lancamentos.origem_tipo = 'venda' THEN lancamentos.origem_id
                                 ELSE (SELECT o.origem_id FROM lancamentos o
                                        WHERE o.id = lancamentos.estorno_de AND o.origem_tipo = 'venda') END), descricao)
       ELSE descricao END AS descricao,
  categoria, valor_centavos, forma_pagamento,
  lancamentos.vencimento::text AS vencimento, pago_em, status, estorno_de, estorno_motivo`;

// Linha como o `pg` entrega (pago_em é Date) e a mesma linha no contrato da API (pago_em em ISO).
type LinhaBanco = Omit<Lancamento, 'pago_em'> & { pago_em: Date | null };
const paraLancamento = (r: LinhaBanco): Lancamento => ({ ...r, pago_em: r.pago_em ? r.pago_em.toISOString() : null });

// "Hoje" é sempre a data de São Paulo (ADR 005), nunca a data UTC do servidor.
async function hojeEm(c: pg.PoolClient, agora: Date): Promise<string> {
  const r = await c.query("SELECT (($1::timestamptz AT TIME ZONE $2::text)::date)::text AS hoje", [agora, FUSO]);
  return r.rows[0].hoje as string;
}

// Limites do período em datas de calendário (AAAA-MM-DD). Mês = do dia 1 ao último dia, inclusive.
function limites(periodo: 'dia' | 'mes', ref: string): { de: string; ate: string } {
  if (periodo === 'dia') return { de: ref, ate: ref };
  const ano = Number(ref.slice(0, 4));
  const mes = Number(ref.slice(5, 7));
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const prefixo = ref.slice(0, 8);
  return { de: `${prefixo}01`, ate: `${prefixo}${String(ultimo).padStart(2, '0')}` };
}

// Só o que tem `pago_em` movimenta o caixa; o dia é o dia de São Paulo (parâmetros: de, ate, fuso).
const NO_PERIODO = `pago_em >= ($1::date)::timestamp AT TIME ZONE $3::text
  AND pago_em < (($2::date + 1)::timestamp) AT TIME ZONE $3::text`;

function responderErro(reply: FastifyReply, err: unknown) {
  if (err instanceof ErroFinanceiro) {
    if (err.codigo === 'nao_encontrado') return naoEncontrado(reply);
    return reply.code(409).send({ erro: err.codigo });
  }
  throw err;
}

// Financeiro (S06, RF-FIN-02…05). Todas as rotas exigem o Dono (RN-10): o Vendedor nunca chega aqui.
// A empresa e o autor vêm da sessão; a RLS é a segunda trava.
export async function registrarRotasFinanceiro(app: FastifyInstance, deps: Deps, g: Guardas): Promise<void> {
  const { pool, agora } = deps;
  const rotas = app.withTypeProvider<ZodTypeProvider>();
  const soDono = [g.exigirSessao, g.exigirPerfil('dono')];
  const erros = { 401: erroSchema, 403: erroSchema };

  // Lançamento manual do Dono: despesa (saída) ou receita (entrada, ADR 015). Mesmas regras; muda o sentido.
  type Manual = { tipo: 'saida'; origem: 'despesa' } | { tipo: 'entrada'; origem: 'receita' };
  async function criarManual(s: ReturnType<typeof sessaoDe>, d: DespesaEntrada, m: Manual): Promise<string | null> {
    const quando = agora();
    return withEmpresa(pool, s.empresaId, async (c) => {
      // A categoria tem de ser uma categoria FINANCEIRA ativa da empresa; o lançamento guarda o nome cadastrado.
      const categoria = await nomeDaCategoriaFinanceira(c, d.categoria);
      if (categoria === null) return null;
      const { id: novo } = await registrarLancamento(
        c,
        { empresaId: s.empresaId, autorId: s.usuarioId, agora: quando },
        {
          tipo: m.tipo,
          origem_tipo: m.origem,
          origem_id: null,
          descricao: d.descricao,
          categoria,
          valor_centavos: d.valor_centavos,
          forma_pagamento: d.forma_pagamento,
          vencimento: d.vencimento,
          paga: d.paga,
        },
      );
      await registrarEvento(c, {
        empresaId: s.empresaId,
        atorTipo: 'usuario',
        atorId: s.usuarioId,
        alvoId: novo,
        tipo: `${m.origem}_criada`,
        em: quando,
      });
      return novo;
    });
  }

  rotas.post(
    '/financeiro/despesas',
    {
      preValidation: soDono,
      schema: {
        tags: ['financeiro'],
        summary: 'Registra uma despesa, em aberto ou já paga (Dono)',
        security: sessaoCookie,
        body: despesaEntradaSchema,
        response: { 201: idCriadoSchema, 400: erroSchema, ...erros },
      },
    },
    async (request, reply) => {
      const id = await criarManual(sessaoDe(request), request.body, { tipo: 'saida', origem: 'despesa' });
      if (id === null) return reply.code(400).send({ erro: 'categoria_invalida' });
      return reply.code(201).send({ id });
    },
  );

  rotas.post(
    '/financeiro/receitas',
    {
      preValidation: soDono,
      schema: {
        tags: ['financeiro'],
        summary: 'Registra uma receita manual (entrada sem venda), a receber ou já recebida (Dono)',
        security: sessaoCookie,
        body: receitaEntradaSchema,
        response: { 201: idCriadoSchema, 400: erroSchema, ...erros },
      },
    },
    async (request, reply) => {
      const id = await criarManual(sessaoDe(request), request.body, { tipo: 'entrada', origem: 'receita' });
      if (id === null) return reply.code(400).send({ erro: 'categoria_invalida' });
      return reply.code(201).send({ id });
    },
  );

  // Colunas e JOINs de leitura que enriquecem a conta com o que a originou: parcela de compra ⇒ pedido, fornecedor e
  // "k de n" (S20 · E1); lançamento de venda ⇒ número da venda e cliente (S22 · E4). Só leitura de Compras e Vendas,
  // dentro do `withEmpresa` (RLS força a empresa); despesa e receita ficam com NULL nestes campos.
  // `h` = o parâmetro que traz "hoje" (ex.: '$1'), para classificar a situação pelo vencimento.
  const colunasConta = (h: string) => `${COLUNAS},
                CASE WHEN lancamentos.vencimento < ${h}::date THEN 'vencida'
                     WHEN lancamentos.vencimento = ${h}::date THEN 'hoje'
                     WHEN lancamentos.vencimento <= ${h}::date + 7 THEN 'proximos_7_dias'
                     ELSE 'depois' END AS situacao,
                pc.numero AS pedido_numero,
                pc.fornecedor_nome,
                pc.parcela_numero,
                pc.parcelas_total,
                vv.venda_numero,
                vv.cliente_nome`;
  const JOINS_CONTA = `
           LEFT JOIN LATERAL (
                  SELECT p.numero,
                         f.nome AS fornecedor_nome,
                         pp.ordem + 1 AS parcela_numero,
                         (SELECT count(*)::int FROM parcelas_pedido_compra t WHERE t.pedido_id = p.id) AS parcelas_total
                    FROM pedidos_compra p
                    JOIN fornecedores f ON f.empresa_id = p.empresa_id AND f.id = p.fornecedor_id
                    LEFT JOIN parcelas_pedido_compra pp ON pp.pedido_id = p.id AND pp.lancamento_id = lancamentos.id
                   WHERE lancamentos.origem_tipo = 'compra' AND p.id = lancamentos.origem_id
                ) pc ON true
           LEFT JOIN LATERAL (
                  SELECT v.numero AS venda_numero, cl.nome AS cliente_nome
                    FROM vendas v
                    LEFT JOIN clientes cl ON cl.empresa_id = v.empresa_id AND cl.id = v.cliente_id
                   WHERE lancamentos.origem_tipo = 'venda' AND v.id = lancamentos.origem_id
                ) vv ON true`;

  // Contas em aberto de um sentido (saída = a pagar; entrada = a receber), por vencimento, com a situação.
  async function contasEmAberto(s: ReturnType<typeof sessaoDe>, tipo: 'entrada' | 'saida') {
    const quando = agora();
    return withEmpresa(pool, s.empresaId, async (c) => {
      const hoje = await hojeEm(c, quando);
      const r = await c.query(
        `SELECT ${colunasConta('$1')}
           FROM lancamentos ${JOINS_CONTA}
          WHERE status = 'aberto' AND tipo = $2
          ORDER BY lancamentos.vencimento, criado_em, id
          LIMIT ${LIMITE_LINHAS}`,
        [hoje, tipo],
      );
      const linhas = r.rows as (LinhaBanco & { situacao: SituacaoConta })[];
      return { hoje, contas: linhas.map((l) => ({ ...paraLancamento(l), situacao: l.situacao })) };
    });
  }

  // S22 · E4 (D-G9): entradas JÁ RECEBIDAS (vendas à vista e receitas manuais) cujo recebimento caiu no mês de `data`
  // (omitido = mês de hoje, em São Paulo), mais recentes primeiro. O estorno não é recebimento (origem 'estorno').
  async function contasRecebidas(s: ReturnType<typeof sessaoDe>, data: string | undefined) {
    const quando = agora();
    return withEmpresa(pool, s.empresaId, async (c) => {
      const hoje = await hojeEm(c, quando);
      const { de, ate } = limites('mes', data ?? hoje);
      const r = await c.query(
        `SELECT ${colunasConta('$4')}
           FROM lancamentos ${JOINS_CONTA}
          WHERE status = 'pago' AND tipo = 'entrada' AND origem_tipo <> 'estorno' AND ${NO_PERIODO}
          ORDER BY pago_em DESC, id
          LIMIT ${LIMITE_LINHAS}`,
        [de, ate, FUSO, hoje],
      );
      const linhas = r.rows as (LinhaBanco & { situacao: SituacaoConta })[];
      return { hoje, de, ate, contas: linhas.map((l) => ({ ...paraLancamento(l), situacao: l.situacao })) };
    });
  }

  rotas.get(
    '/financeiro/contas-a-pagar',
    {
      preValidation: soDono,
      schema: {
        tags: ['financeiro'],
        summary: 'Contas a pagar em aberto, por vencimento, com a situação de cada uma (Dono)',
        security: sessaoCookie,
        response: { 200: contasAPagarResponseSchema, ...erros },
      },
    },
    async (request) => contasEmAberto(sessaoDe(request), 'saida'),
  );

  rotas.get(
    '/financeiro/contas-a-receber',
    {
      preValidation: soDono,
      schema: {
        tags: ['financeiro'],
        summary:
          'Contas a receber (Dono): em aberto por vencimento (padrão) ou, com situacao=recebidas, as entradas já recebidas do mês, vendas inclusive',
        security: sessaoCookie,
        querystring: contasAReceberQuerySchema,
        response: { 200: contasAReceberResponseSchema, 400: erroSchema, ...erros },
      },
    },
    async (request) =>
      request.query.situacao === 'recebidas'
        ? contasRecebidas(sessaoDe(request), request.query.data)
        : contasEmAberto(sessaoDe(request), 'entrada'),
  );

  // S21 · E2/E3: detalhe do que originou a parcela. Só LEITURA das tabelas de Compras e Vendas, dentro do
  // `withEmpresa` (RLS força a empresa: id de outra empresa não existe aqui ⇒ 404). Nada é gravado.
  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  async function origemDaConta(s: ReturnType<typeof sessaoDe>, id: string): Promise<OrigemConta | null> {
    return withEmpresa(pool, s.empresaId, async (c) => {
      const l = await c.query(`SELECT ${COLUNAS} FROM lancamentos WHERE id = $1`, [id]);
      const linha = l.rows[0] as LinhaBanco | undefined;
      if (!linha) return null;
      const conta = {
        id: linha.id,
        tipo: linha.tipo,
        descricao: linha.descricao,
        categoria: linha.categoria,
        valor_centavos: linha.valor_centavos,
        forma_pagamento: linha.forma_pagamento,
        vencimento: linha.vencimento,
        status: linha.status,
      };
      const base = { tipo: 'manual' as const, conta, compra: null, venda: null };

      if (linha.origem_tipo === 'compra' && linha.origem_id) {
        const p = await c.query(
          `SELECT p.id, p.numero, p.status, p.total_centavos, p.criado_em, p.recebido_em, f.nome AS fornecedor_nome
             FROM pedidos_compra p
             JOIN fornecedores f ON f.empresa_id = p.empresa_id AND f.id = p.fornecedor_id
            WHERE p.id = $1`,
          [linha.origem_id],
        );
        const ped = p.rows[0];
        if (!ped) return base;
        const itens = await c.query(
          `SELECT produto_nome, codigo, cor, tamanho, quantidade,
                  custo_unitario_centavos AS valor_unitario_centavos,
                  quantidade * custo_unitario_centavos AS subtotal_centavos
             FROM itens_pedido_compra WHERE pedido_id = $1
            ORDER BY produto_nome, cor, tamanho, codigo`,
          [ped.id],
        );
        const parcelas = await c.query(
          `SELECT pp.ordem + 1 AS numero, pp.vencimento::text AS vencimento, pp.valor_centavos,
                  l.status, l.forma_pagamento, (pp.lancamento_id = $2) AS atual
             FROM parcelas_pedido_compra pp
             JOIN lancamentos l ON l.empresa_id = pp.empresa_id AND l.id = pp.lancamento_id
            WHERE pp.pedido_id = $1
            ORDER BY pp.ordem`,
          [ped.id, id],
        );
        return {
          ...base,
          tipo: 'compra',
          compra: {
            pedido_id: ped.id,
            numero: ped.numero,
            status: ped.status,
            fornecedor_nome: ped.fornecedor_nome,
            criado_em: iso(ped.criado_em) as string,
            recebido_em: iso(ped.recebido_em),
            total_centavos: ped.total_centavos,
            itens: itens.rows,
            parcelas: parcelas.rows,
          },
        };
      }

      if (linha.origem_tipo === 'venda' && linha.origem_id) {
        const v = await c.query(
          `SELECT v.id, v.numero, v.status, v.subtotal_centavos, v.desconto_centavos, v.total_centavos, v.criado_em,
                  cl.nome AS cliente_nome
             FROM vendas v
             LEFT JOIN clientes cl ON cl.empresa_id = v.empresa_id AND cl.id = v.cliente_id
            WHERE v.id = $1`,
          [linha.origem_id],
        );
        const ven = v.rows[0];
        if (!ven) return base;
        const itens = await c.query(
          `SELECT produto_nome, codigo, cor, tamanho, quantidade,
                  preco_unitario_centavos AS valor_unitario_centavos,
                  quantidade * preco_unitario_centavos AS subtotal_centavos
             FROM itens_venda WHERE venda_id = $1
            ORDER BY produto_nome, cor, tamanho, codigo`,
          [ven.id],
        );
        const pagamentos = await c.query(
          'SELECT forma, valor_centavos FROM pagamentos_venda WHERE venda_id = $1 ORDER BY ordem',
          [ven.id],
        );
        return {
          ...base,
          tipo: 'venda',
          venda: {
            venda_id: ven.id,
            numero: ven.numero,
            status: ven.status,
            cliente_nome: ven.cliente_nome,
            criado_em: iso(ven.criado_em) as string,
            subtotal_centavos: ven.subtotal_centavos,
            desconto_centavos: ven.desconto_centavos,
            total_centavos: ven.total_centavos,
            itens: itens.rows,
            pagamentos: pagamentos.rows,
          },
        };
      }
      return base;
    });
  }

  rotas.get(
    '/financeiro/lancamentos/:id/origem',
    {
      preValidation: soDono,
      schema: {
        tags: ['financeiro'],
        summary: 'Detalhe do que originou uma conta: pedido de compra, venda ou a própria conta manual (Dono)',
        security: sessaoCookie,
        params: lancamentoIdParamsSchema,
        response: { 200: origemContaSchema, 400: erroSchema, 404: erroSchema, ...erros },
      },
    },
    async (request, reply) => {
      const o = await origemDaConta(sessaoDe(request), request.params.id);
      return o ?? naoEncontrado(reply);
    },
  );

  rotas.post(
    '/financeiro/lancamentos/:id/pagar',
    {
      preValidation: soDono,
      schema: {
        tags: ['financeiro'],
        summary: 'Dá baixa numa conta em aberto: paga (a pagar) ou recebida (a receber) (Dono)',
        security: sessaoCookie,
        params: lancamentoIdParamsSchema,
        body: pagarEntradaSchema,
        response: { 204: semConteudo, 400: erroSchema, 404: erroSchema, 409: erroSchema, ...erros },
      },
    },
    async (request, reply) => {
      const s = sessaoDe(request);
      const quando = agora();
      try {
        await withEmpresa(pool, s.empresaId, async (c) => {
          await pagarLancamento(
            c,
            { empresaId: s.empresaId, autorId: s.usuarioId, agora: quando },
            request.params.id,
            request.body.forma_pagamento,
          );
          await registrarEvento(c, {
            empresaId: s.empresaId,
            atorTipo: 'usuario',
            atorId: s.usuarioId,
            alvoId: request.params.id,
            tipo: 'lancamento_pago',
            em: quando,
          });
        });
        return reply.code(204).send(null);
      } catch (err) {
        return responderErro(reply, err);
      }
    },
  );

  rotas.post(
    '/financeiro/lancamentos/:id/estornar',
    {
      preValidation: soDono,
      schema: {
        tags: ['financeiro'],
        summary: 'Estorna um lançamento: cria o inverso ligado ao original, com motivo; nada é apagado (Dono)',
        security: sessaoCookie,
        params: lancamentoIdParamsSchema,
        body: estornarEntradaSchema,
        response: { 201: idCriadoSchema, 400: erroSchema, 404: erroSchema, 409: erroSchema, ...erros },
      },
    },
    async (request, reply) => {
      const s = sessaoDe(request);
      const quando = agora();
      try {
        const id = await withEmpresa(pool, s.empresaId, async (c) => {
          const { id: estorno } = await estornarLancamento(
            c,
            { empresaId: s.empresaId, autorId: s.usuarioId, agora: quando },
            request.params.id,
            request.body.motivo,
          );
          await registrarEvento(c, {
            empresaId: s.empresaId,
            atorTipo: 'usuario',
            atorId: s.usuarioId,
            alvoId: request.params.id,
            tipo: 'lancamento_estornado',
            em: quando,
          });
          return estorno;
        });
        return reply.code(201).send({ id });
      } catch (err) {
        return responderErro(reply, err);
      }
    },
  );

  rotas.post(
    '/financeiro/vendas/:id/estornar',
    {
      preValidation: soDono,
      schema: {
        tags: ['financeiro'],
        summary: 'Estorna uma venda inteira: um estorno para cada pagamento dela, de uma vez (Dono)',
        security: sessaoCookie,
        params: origemIdParamsSchema,
        body: estornarEntradaSchema,
        response: { 201: estornoVendaResponseSchema, 400: erroSchema, 404: erroSchema, 409: erroSchema, ...erros },
      },
    },
    async (request, reply) => {
      const s = sessaoDe(request);
      const quando = agora();
      try {
        const { ids } = await withEmpresa(pool, s.empresaId, async (c) => {
          const estornos = await estornarOrigem(
            c,
            { empresaId: s.empresaId, autorId: s.usuarioId, agora: quando },
            'venda',
            request.params.id,
            request.body.motivo,
          );
          await registrarEvento(c, {
            empresaId: s.empresaId,
            atorTipo: 'usuario',
            atorId: s.usuarioId,
            alvoId: request.params.id,
            tipo: 'venda_estornada',
            em: quando,
          });
          return estornos;
        });
        return reply.code(201).send({ ids });
      } catch (err) {
        return responderErro(reply, err);
      }
    },
  );

  rotas.get(
    '/financeiro/extrato',
    {
      preValidation: soDono,
      schema: {
        tags: ['financeiro'],
        summary: 'Lançamentos que movimentaram o caixa em um dia, do mais recente ao mais antigo (Dono)',
        security: sessaoCookie,
        querystring: extratoQuerySchema,
        response: { 200: extratoResponseSchema, 400: erroSchema, ...erros },
      },
    },
    async (request) => {
      const s = sessaoDe(request);
      const quando = agora();
      return withEmpresa(pool, s.empresaId, async (c) => {
        const data = request.query.data ?? (await hojeEm(c, quando));
        const r = await c.query(
          `SELECT ${COLUNAS} FROM lancamentos
            WHERE ${NO_PERIODO}
            ORDER BY pago_em DESC, id
            LIMIT ${LIMITE_LINHAS}`,
          [data, data, FUSO],
        );
        return { data, lancamentos: (r.rows as LinhaBanco[]).map(paraLancamento) };
      });
    },
  );

  rotas.get(
    '/financeiro/relatorio',
    {
      preValidation: soDono,
      schema: {
        tags: ['financeiro'],
        summary: 'Entradas × saídas do dia ou do mês, por forma de pagamento e por categoria (Dono)',
        security: sessaoCookie,
        querystring: relatorioQuerySchema,
        response: { 200: relatorioSchema, 400: erroSchema, ...erros },
      },
    },
    async (request) => {
      const s = sessaoDe(request);
      const quando = agora();
      const { periodo } = request.query;
      return withEmpresa(pool, s.empresaId, async (c) => {
        const ref = request.query.data ?? (await hojeEm(c, quando));
        const { de, ate } = limites(periodo, ref);
        const somas = `coalesce(sum(valor_centavos) FILTER (WHERE tipo = 'entrada'), 0) AS entradas,
                       coalesce(sum(valor_centavos) FILTER (WHERE tipo = 'saida'), 0) AS saidas`;
        const porForma = await c.query(
          `SELECT forma_pagamento, ${somas} FROM lancamentos
            WHERE ${NO_PERIODO} GROUP BY forma_pagamento ORDER BY forma_pagamento`,
          [de, ate, FUSO],
        );
        // Categoria é texto livre: "Aluguel" e "aluguel" somam juntas (ADR 005).
        const porCategoria = await c.query(
          `SELECT coalesce(min(categoria), $4::text) AS categoria, ${somas} FROM lancamentos
            WHERE ${NO_PERIODO} GROUP BY lower(categoria)
            ORDER BY sum(valor_centavos) DESC, 1`,
          [de, ate, FUSO, SEM_CATEGORIA],
        );
        // sum() de inteiros volta como texto (bigint); os valores cabem com folga em Number.
        const linha = (r: { entradas: string; saidas: string }) => ({
          entradas_centavos: Number(r.entradas),
          saidas_centavos: Number(r.saidas),
        });
        const forma = porForma.rows.map((r) => ({ forma_pagamento: r.forma_pagamento, ...linha(r) }));
        const entradas = forma.reduce((t, f) => t + f.entradas_centavos, 0);
        const saidas = forma.reduce((t, f) => t + f.saidas_centavos, 0);
        return {
          periodo,
          de,
          ate,
          entradas_centavos: entradas,
          saidas_centavos: saidas,
          saldo_centavos: entradas - saidas,
          por_forma: forma,
          por_categoria: porCategoria.rows.map((r) => ({ categoria: r.categoria, ...linha(r) })),
        };
      });
    },
  );
}
