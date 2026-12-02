import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../src/db.js';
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

// S21 · E2/E3 (plano aprimoramentos-geral-2026-12-01): GET /financeiro/lancamentos/:id/origem devolve o detalhe do
// que originou a parcela (pedido de compra, venda ou a própria conta manual). Só ids/nomes criados aqui (L-0008).
interface Origem {
  tipo: 'compra' | 'venda' | 'manual';
  conta: { id: string; descricao: string | null; categoria: string | null; valor_centavos: number; vencimento: string; status: string };
  compra: null | {
    numero: number;
    fornecedor_nome: string;
    total_centavos: number;
    itens: { produto_nome: string; cor: string; tamanho: string; quantidade: number; valor_unitario_centavos: number; subtotal_centavos: number }[];
    parcelas: { numero: number; vencimento: string; valor_centavos: number; status: string; atual: boolean }[];
  };
  venda: null | {
    numero: number;
    cliente_nome: string | null;
    subtotal_centavos: number;
    desconto_centavos: number;
    total_centavos: number;
    itens: { produto_nome: string; cor: string; tamanho: string; quantidade: number; valor_unitario_centavos: number; subtotal_centavos: number }[];
    pagamentos: { forma: string; valor_centavos: number }[];
  };
}

describe('Detalhe da origem de uma conta (S21 · E2/E3)', () => {
  let pool: pg.Pool;
  let owner: pg.Pool;
  let app: FastifyInstance;
  let adminCli: Cliente;
  const relogio = new Relogio();
  let seq = 0;
  const celular = () => `119${String(70_000_000 + ++seq).padStart(8, '0')}`;

  async function loja(nome: string) {
    const p = await prepararEmpresa(app, adminCli, nome);
    const vendedor = await novoAparelho(app, p.empresa);
    const pin = await vendedor.post('/acesso/pin', { usuario_id: p.vendedorId, pin: PIN_VENDEDOR });
    if (pin.statusCode !== 200) throw new Error(`PIN do vendedor falhou: ${pin.statusCode}`);
    const cat = await p.dono.post('/categorias', { nome: 'Sutiã', atributos: ['Bojo'], tipo: 'produto' });
    if (cat.statusCode !== 201) throw new Error(`categoria falhou: ${cat.statusCode} ${cat.body}`);
    return { dono: p.dono, vendedor, categoria: (cat.json() as { id: string }).id };
  }
  type Loja = Awaited<ReturnType<typeof loja>>;

  async function peca(l: Loja, nome: string) {
    const prod = await l.dono.post('/produtos', {
      nome,
      categoria_id: l.categoria,
      porte: 'slim',
      atributos: ['Bojo'],
      fornecedor: 'Oficina',
      custo_centavos: 4500,
      preco_centavos: 8990,
      skus: [{ tamanho: 'M', cor: 'Preto', estoque_inicial: 5, estoque_minimo: 1 }],
    });
    if (prod.statusCode !== 201) throw new Error(`produto falhou: ${prod.statusCode} ${prod.body}`);
    return (prod.json() as { skus: { id: string }[] }).skus[0]?.id as string;
  }

  async function pedidoRecebido(l: Loja, fornecedor: string, produto: string) {
    const skuId = await peca(l, produto);
    const f = await l.dono.post('/fornecedores', { nome: fornecedor, whatsapp: celular(), cnpj: null });
    if (f.statusCode !== 201) throw new Error(`fornecedor falhou: ${f.statusCode} ${f.body}`);
    const ped = await l.dono.post('/compras', {
      fornecedor_id: (f.json() as { id: string }).id,
      itens: [{ sku_id: skuId, quantidade: 2, custo_centavos: 4500 }],
    });
    if (ped.statusCode !== 201) throw new Error(`pedido falhou: ${ped.statusCode} ${ped.body}`);
    const { id, numero } = ped.json() as { id: string; numero: number };
    await l.dono.post(`/compras/${id}/enviar`);
    const rec = await l.dono.post(`/compras/${id}/receber`, {
      parcelas: [
        { valor_centavos: 5000, vencimento: '2026-11-20' },
        { valor_centavos: 4000, vencimento: '2026-12-20' },
      ],
    });
    if (rec.statusCode !== 200) throw new Error(`receber falhou: ${rec.statusCode} ${rec.body}`);
    const contas = ((await l.dono.get('/financeiro/contas-a-pagar')).json() as { contas: { id: string; origem_id: string; valor_centavos: number }[] }).contas;
    return { id, numero, contas: contas.filter((c) => c.origem_id === id) };
  }

  const origem = (cli: Cliente, id: string) => cli.get(`/financeiro/lancamentos/${id}/origem`);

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

  it('parcela de compra: fornecedor, pedido, itens com cor/tamanho/qtd/valor e todas as parcelas do pedido', async () => {
    const l = await loja('Origem compra');
    const forn = `Atelier ${randomUUID().slice(0, 8)}`;
    const prod = `Sutiã ${randomUUID().slice(0, 8)}`;
    const ped = await pedidoRecebido(l, forn, prod);
    const segunda = ped.contas.find((c) => c.valor_centavos === 4000) as { id: string };
    const res = await origem(l.dono, segunda.id);
    expect(res.statusCode).toBe(200);
    const o = res.json() as Origem;
    expect(o.tipo).toBe('compra');
    expect(o.venda).toBeNull();
    expect(o.compra).toMatchObject({ numero: ped.numero, fornecedor_nome: forn, total_centavos: 9000 });
    expect(o.compra?.itens).toEqual([
      expect.objectContaining({
        produto_nome: prod,
        cor: 'Preto',
        tamanho: 'M',
        quantidade: 2,
        valor_unitario_centavos: 4500,
        subtotal_centavos: 9000,
      }),
    ]);
    expect(o.compra?.parcelas.map((p) => [p.numero, p.vencimento, p.valor_centavos, p.status, p.atual])).toEqual([
      [1, '2026-11-20', 5000, 'aberto', false],
      [2, '2026-12-20', 4000, 'aberto', true],
    ]);
  });

  it('parcela de venda: cliente, itens, desconto, total e pagamentos', async () => {
    const l = await loja('Origem venda');
    const prod = `Body ${randomUUID().slice(0, 8)}`;
    const skuId = await peca(l, prod);
    const nomeCli = `Cliente ${randomUUID().slice(0, 8)}`;
    const v = await l.vendedor.post('/vendas', {
      itens: [{ sku_id: skuId, quantidade: 2 }],
      cliente: { celular: celular(), nome: nomeCli },
      desconto: { tipo: 'valor', centavos: 1000 },
      pagamentos: [
        { forma: 'pix', valor_centavos: 10000 },
        { forma: 'dinheiro', valor_centavos: 6980 },
      ],
    });
    expect(v.statusCode).toBe(201);
    const vendaId = (v.json() as { id: string }).id;
    const linhas = await owner.query(
      "SELECT id FROM lancamentos WHERE origem_tipo = 'venda' AND origem_id = $1 ORDER BY valor_centavos DESC",
      [vendaId],
    );
    const res = await origem(l.dono, linhas.rows[0].id as string);
    expect(res.statusCode).toBe(200);
    const o = res.json() as Origem;
    expect(o.tipo).toBe('venda');
    expect(o.compra).toBeNull();
    expect(o.venda).toMatchObject({ cliente_nome: nomeCli, subtotal_centavos: 17980, desconto_centavos: 1000, total_centavos: 16980 });
    expect(o.venda?.itens).toEqual([
      expect.objectContaining({ produto_nome: prod, cor: 'Preto', tamanho: 'M', quantidade: 2, valor_unitario_centavos: 8990, subtotal_centavos: 17980 }),
    ]);
    expect(o.venda?.pagamentos.map((p) => [p.forma, p.valor_centavos])).toEqual([
      ['pix', 10000],
      ['dinheiro', 6980],
    ]);
  });

  it('despesa manual: devolve a própria conta, sem pedido nem venda', async () => {
    const l = await loja('Origem manual');
    const desc = `Luz ${randomUUID().slice(0, 8)}`;
    const criada = await l.dono.post('/financeiro/despesas', {
      descricao: desc,
      categoria: 'Outros',
      valor_centavos: 1500,
      vencimento: '2026-12-10',
      forma_pagamento: null,
      paga: false,
    });
    expect(criada.statusCode).toBe(201);
    const res = await origem(l.dono, (criada.json() as { id: string }).id);
    expect(res.statusCode).toBe(200);
    const o = res.json() as Origem;
    expect(o).toMatchObject({ tipo: 'manual', compra: null, venda: null });
    expect(o.conta).toMatchObject({ descricao: desc, categoria: 'Outros', valor_centavos: 1500, vencimento: '2026-12-10', status: 'aberto' });
  });

  it('o Vendedor recebe 403 (Financeiro é do Dono)', async () => {
    const l = await loja('Origem vendedor');
    const ped = await pedidoRecebido(l, `F ${randomUUID().slice(0, 8)}`, `P ${randomUUID().slice(0, 8)}`);
    const id = (ped.contas[0] as { id: string }).id;
    const res = await origem(l.vendedor, id);
    expect(res.statusCode).toBe(403);
    expect(res.body).not.toContain(ped.id);
  });

  it('empresa B não lê a origem da conta da empresa A (404, sem vazar o fornecedor)', async () => {
    const a = await loja('Origem isola A');
    const b = await loja('Origem isola B');
    const forn = `Segredo ${randomUUID().slice(0, 8)}`;
    const ped = await pedidoRecebido(a, forn, `P ${randomUUID().slice(0, 8)}`);
    const id = (ped.contas[0] as { id: string }).id;
    const res = await origem(b.dono, id);
    expect(res.statusCode).toBe(404);
    expect(res.body).not.toContain(forn);
    expect((await origem(a.dono, id)).statusCode).toBe(200);
  });

  it('id inexistente devolve 404 e id inválido 400', async () => {
    const l = await loja('Origem inexistente');
    expect((await origem(l.dono, randomUUID())).statusCode).toBe(404);
    expect((await origem(l.dono, 'nao-e-uuid')).statusCode).toBe(400);
  });
});
