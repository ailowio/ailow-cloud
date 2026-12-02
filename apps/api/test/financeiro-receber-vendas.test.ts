import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool, withEmpresa } from '../src/db.js';
import { registrarLancamento } from '../src/financeiro/lancamentos.js';
import {
  Cliente,
  PIN_VENDEDOR,
  Relogio,
  adminPool,
  appDeTeste,
  loginAdmin,
  novoAparelho,
  prepararEmpresa,
  semearAdmin,
} from './helpers.js';

// S22 · E4 · D-G9 (plano aprimoramentos-geral-2026-12-01): Contas a receber lista TAMBÉM as vendas.
// GET /financeiro/contas-a-receber?situacao=abertas (padrão, inalterado) | recebidas (entradas já recebidas do mês,
// inclusive vendas à vista). Só ids/nomes criados aqui (L-0008). Relógio padrão: 11/11/2026 (mês 2026-11).
interface Conta {
  id: string;
  origem_tipo: string;
  origem_id: string | null;
  descricao: string | null;
  valor_centavos: number;
  forma_pagamento: string | null;
  vencimento: string;
  pago_em: string | null;
  status: string;
  venda_numero?: number | null;
  cliente_nome?: string | null;
}
interface Resposta {
  hoje: string;
  contas: Conta[];
  de?: string;
  ate?: string;
}

describe('Vendas em Contas a receber (S22 · E4 · D-G9)', () => {
  let pool: pg.Pool;
  let owner: pg.Pool;
  let app: FastifyInstance;
  let adminCli: Cliente;
  const relogio = new Relogio();
  let seq = 0;
  const celular = () => `119${String(60_000_000 + ++seq).padStart(8, '0')}`;

  async function loja(nome: string) {
    const p = await prepararEmpresa(app, adminCli, nome);
    const vendedor = await novoAparelho(app, p.empresa);
    const pin = await vendedor.post('/acesso/pin', { usuario_id: p.vendedorId, pin: PIN_VENDEDOR });
    if (pin.statusCode !== 200) throw new Error(`PIN do vendedor falhou: ${pin.statusCode}`);
    const cat = await p.dono.post('/categorias', { nome: 'Sutiã', atributos: ['Bojo'], tipo: 'produto' });
    if (cat.statusCode !== 201) throw new Error(`categoria falhou: ${cat.statusCode} ${cat.body}`);
    const sku = await peca(p.dono, (cat.json() as { id: string }).id, `Peça ${randomUUID().slice(0, 8)}`);
    return { dono: p.dono, vendedor, empresaId: p.empresa.empresaId, donoId: p.empresa.donoId, sku };
  }
  type Loja = Awaited<ReturnType<typeof loja>>;

  async function peca(dono: Cliente, categoria: string, nome: string) {
    const prod = await dono.post('/produtos', {
      nome,
      categoria_id: categoria,
      porte: 'slim',
      atributos: ['Bojo'],
      fornecedor: 'Oficina',
      custo_centavos: 4500,
      preco_centavos: 8990,
      skus: [{ tamanho: 'M', cor: 'Preto', estoque_inicial: 20, estoque_minimo: 1 }],
    });
    if (prod.statusCode !== 201) throw new Error(`produto falhou: ${prod.statusCode} ${prod.body}`);
    return (prod.json() as { skus: { id: string }[] }).skus[0]?.id as string;
  }

  // Venda à vista (Pix). Devolve o id da venda e o do lançamento que ela gerou.
  async function vender(l: Loja, cliente = `Cliente ${randomUUID().slice(0, 8)}`): Promise<{ vendaId: string; lancId: string }> {
    const v = await l.vendedor.post('/vendas', {
      itens: [{ sku_id: l.sku, quantidade: 1 }],
      cliente: { celular: celular(), nome: cliente },
      desconto: { tipo: 'nenhum' },
      pagamentos: [{ forma: 'pix', valor_centavos: 8990 }],
    });
    if (v.statusCode !== 201) throw new Error(`venda falhou: ${v.statusCode} ${v.body}`);
    const vendaId = (v.json() as { id: string }).id;
    const r = await owner.query("SELECT id FROM lancamentos WHERE origem_tipo = 'venda' AND origem_id = $1", [vendaId]);
    return { vendaId, lancId: r.rows[0].id as string };
  }

  const listar = async (cli: Cliente, query = ''): Promise<Resposta> =>
    (await cli.get(`/financeiro/contas-a-receber${query}`)).json() as Resposta;
  const somaAbertas = (r: Resposta) => r.contas.reduce((s, c) => s + c.valor_centavos, 0);

  beforeAll(async () => {
    pool = createPool(process.env.DATABASE_URL_TEST as string, 8);
    owner = adminPool();
    app = await appDeTeste(pool, relogio);
    adminCli = await loginAdmin(app, relogio, await semearAdmin(pool));
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
    await owner.end();
  });

  it('venda à vista aparece em Recebidas com número da venda e cliente, e não em A receber', async () => {
    const l = await loja('Receber venda');
    const nomeCli = `Cliente ${randomUUID().slice(0, 8)}`;
    const { vendaId, lancId } = await vender(l, nomeCli);
    const numero = (await owner.query('SELECT numero FROM vendas WHERE id = $1', [vendaId])).rows[0].numero as number;

    const rec = await listar(l.dono, '?situacao=recebidas');
    const conta = rec.contas.find((c) => c.id === lancId);
    expect(conta).toMatchObject({
      origem_tipo: 'venda',
      origem_id: vendaId,
      status: 'pago',
      forma_pagamento: 'pix',
      valor_centavos: 8990,
      venda_numero: numero,
      cliente_nome: nomeCli,
    });
    expect(conta?.pago_em).not.toBeNull();
    expect(rec.de).toBe('2026-11-01');
    expect(rec.ate).toBe('2026-11-30');

    expect((await listar(l.dono)).contas.map((c) => c.id)).not.toContain(lancId);
    expect((await listar(l.dono, '?situacao=abertas')).contas.map((c) => c.id)).not.toContain(lancId);
  });

  it('venda sem cliente devolve cliente_nome nulo ("Sem cliente" é texto da tela)', async () => {
    const l = await loja('Receber sem cliente');
    const { vendaId, lancId } = await vender(l);
    // O vínculo some quando o cliente é excluído (ON DELETE SET NULL): a venda segue, sem cliente.
    await owner.query('UPDATE vendas SET cliente_id = NULL WHERE id = $1', [vendaId]);
    const conta = (await listar(l.dono, '?situacao=recebidas')).contas.find((c) => c.id === lancId);
    expect(conta?.cliente_nome).toBeNull();
    expect(typeof conta?.venda_numero).toBe('number');
  });

  it('o total a receber (abertas) não muda quando a venda à vista entra', async () => {
    const l = await loja('Receber total');
    const r1 = await l.dono.post('/financeiro/receitas', {
      descricao: `Sinal ${randomUUID().slice(0, 8)}`,
      categoria: 'Outros',
      valor_centavos: 25_000,
      vencimento: '2026-11-20',
      forma_pagamento: null,
      paga: false,
    });
    expect(r1.statusCode).toBe(201);
    const antes = somaAbertas(await listar(l.dono));
    expect(antes).toBe(25_000);
    await vender(l, `Cliente ${randomUUID().slice(0, 8)}`);
    const depois = await listar(l.dono);
    expect(somaAbertas(depois)).toBe(antes);
    expect(depois.contas.every((c) => c.status === 'aberto')).toBe(true);
  });

  it('receita manual em aberto continua em A receber; recebida vai para Recebidas; sem campos de venda', async () => {
    const l = await loja('Receber manual');
    const desc = `Encomenda ${randomUUID().slice(0, 8)}`;
    const base = { categoria: 'Outros', valor_centavos: 12_000, vencimento: '2026-11-20' };
    const aberta = await l.dono.post('/financeiro/receitas', { ...base, descricao: desc, forma_pagamento: null, paga: false });
    const recebida = await l.dono.post('/financeiro/receitas', { ...base, descricao: `${desc} paga`, forma_pagamento: 'pix', paga: true });
    const idAberta = (aberta.json() as { id: string }).id;
    const idRecebida = (recebida.json() as { id: string }).id;

    const abertas = await listar(l.dono);
    expect(abertas.contas.map((c) => c.id)).toContain(idAberta);
    expect(abertas.contas.map((c) => c.id)).not.toContain(idRecebida);
    expect(abertas.contas.find((c) => c.id === idAberta)?.venda_numero ?? null).toBeNull();

    const rec = await listar(l.dono, '?situacao=recebidas');
    expect(rec.contas.map((c) => c.id)).toContain(idRecebida);
    expect(rec.contas.map((c) => c.id)).not.toContain(idAberta);
    expect(rec.contas.find((c) => c.id === idRecebida)?.cliente_nome ?? null).toBeNull();
  });

  it('venda a prazo (parcela em aberto) fica em A receber com número e cliente', async () => {
    const l = await loja('Receber a prazo');
    const nomeCli = `Cliente ${randomUUID().slice(0, 8)}`;
    const { vendaId } = await vender(l, nomeCli);
    const { id } = await withEmpresa(pool, l.empresaId, (c) =>
      registrarLancamento(c, { empresaId: l.empresaId, autorId: l.donoId, agora: relogio.agora }, {
        tipo: 'entrada',
        origem_tipo: 'venda',
        origem_id: vendaId,
        descricao: 'Venda',
        categoria: null,
        valor_centavos: 3_000,
        forma_pagamento: null,
        vencimento: '2026-12-20',
        paga: false,
      }),
    );
    const abertas = await listar(l.dono);
    expect(abertas.contas.find((c) => c.id === id)).toMatchObject({ status: 'aberto', cliente_nome: nomeCli, origem_tipo: 'venda' });
    expect((await listar(l.dono, '?situacao=recebidas')).contas.map((c) => c.id)).not.toContain(id);
  });

  it('recorte mensal: data de outro mês não traz a venda de hoje e informa de/ate', async () => {
    const l = await loja('Receber mês');
    const { lancId } = await vender(l, `Cliente ${randomUUID().slice(0, 8)}`);
    const out = await listar(l.dono, '?situacao=recebidas&data=2026-10-15');
    expect(out.contas.map((c) => c.id)).not.toContain(lancId);
    expect([out.de, out.ate]).toEqual(['2026-10-01', '2026-10-31']);
    expect((await listar(l.dono, '?situacao=recebidas&data=2026-11-30')).contas.map((c) => c.id)).toContain(lancId);
  });

  it('situacao inválida é 400', async () => {
    const l = await loja('Receber 400');
    expect((await l.dono.get('/financeiro/contas-a-receber?situacao=todas')).statusCode).toBe(400);
  });

  it('uma empresa não vê a venda da outra em Recebidas', async () => {
    const a = await loja('Receber isola A');
    const b = await loja('Receber isola B');
    const nome = `Segredo ${randomUUID().slice(0, 8)}`;
    const { lancId } = await vender(a, nome);
    const deB = await l_get(b.dono, '?situacao=recebidas');
    expect(deB.body).not.toContain(nome);
    expect((deB.json() as Resposta).contas.map((c) => c.id)).not.toContain(lancId);
    expect((await listar(a.dono, '?situacao=recebidas')).contas.map((c) => c.id)).toContain(lancId);
  });

  it('o Vendedor recebe 403 em Recebidas e no padrão, sem vazar a venda', async () => {
    const l = await loja('Receber vendedor');
    const nome = `Cliente ${randomUUID().slice(0, 8)}`;
    await vender(l, nome);
    for (const q of ['?situacao=recebidas', '']) {
      const res = await l.vendedor.get(`/financeiro/contas-a-receber${q}`);
      expect(res.statusCode).toBe(403);
      expect(res.body).not.toContain(nome);
    }
  });

  const l_get = (cli: Cliente, query: string) => cli.get(`/financeiro/contas-a-receber${query}`);
});
