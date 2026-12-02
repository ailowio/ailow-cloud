import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../src/db.js';
import {
  Cliente,
  Relogio,
  adminPool,
  appDeTeste,
  loginAdmin,
  prepararEmpresa,
  semearAdmin,
} from './helpers.js';

// S20 · E1 (plano aprimoramentos-geral-2026-12-01): a parcela de compra em Contas a pagar traz o número do pedido
// e o nome do fornecedor; a despesa manual continua sem esses campos. Só ids/nomes criados aqui (L-0008).
interface Conta {
  id: string;
  origem_tipo: string;
  origem_id: string | null;
  descricao: string | null;
  valor_centavos: number;
  pedido_numero?: number | null;
  fornecedor_nome?: string | null;
  parcela_numero?: number | null;
  parcelas_total?: number | null;
}

describe('Contas a pagar: parcela de compra com pedido e fornecedor (S20 · E1)', () => {
  let pool: pg.Pool;
  let owner: pg.Pool;
  let app: FastifyInstance;
  let adminCli: Cliente;
  const relogio = new Relogio();
  let seq = 0;

  async function loja(nome: string): Promise<{ dono: Cliente; categoria: string }> {
    const p = await prepararEmpresa(app, adminCli, nome);
    const cat = await p.dono.post('/categorias', { nome: 'Sutiã', atributos: ['Bojo'], tipo: 'produto' });
    if (cat.statusCode !== 201) throw new Error(`categoria falhou: ${cat.statusCode} ${cat.body}`);
    return { dono: p.dono, categoria: (cat.json() as { id: string }).id };
  }

  // Pedido recebido com 2 parcelas; devolve o id do pedido, o número e o nome do fornecedor.
  async function pedidoRecebido(l: { dono: Cliente; categoria: string }, nomeFornecedor: string) {
    const prod = await l.dono.post('/produtos', {
      nome: `Peça ${randomUUID().slice(0, 8)}`,
      categoria_id: l.categoria,
      porte: 'slim',
      atributos: ['Bojo'],
      fornecedor: 'Oficina',
      custo_centavos: 4500,
      preco_centavos: 8990,
      skus: [{ tamanho: 'M', cor: 'Preto', estoque_inicial: 1, estoque_minimo: 1 }],
    });
    if (prod.statusCode !== 201) throw new Error(`produto falhou: ${prod.statusCode} ${prod.body}`);
    const skuId = (prod.json() as { skus: { id: string }[] }).skus[0]?.id as string;
    const tel = `119${String(60_000_000 + ++seq).padStart(8, '0')}`;
    const f = await l.dono.post('/fornecedores', { nome: nomeFornecedor, whatsapp: tel, cnpj: null });
    if (f.statusCode !== 201) throw new Error(`fornecedor falhou: ${f.statusCode} ${f.body}`);
    const ped = await l.dono.post('/compras', {
      fornecedor_id: (f.json() as { id: string }).id,
      itens: [{ sku_id: skuId, quantidade: 2, custo_centavos: 4500 }],
    });
    if (ped.statusCode !== 201) throw new Error(`pedido falhou: ${ped.statusCode} ${ped.body}`);
    const { id, numero } = ped.json() as { id: string; numero: number };
    const env = await l.dono.post(`/compras/${id}/enviar`);
    if (env.statusCode !== 200) throw new Error(`enviar falhou: ${env.statusCode} ${env.body}`);
    const rec = await l.dono.post(`/compras/${id}/receber`, {
      parcelas: [
        { valor_centavos: 5000, vencimento: '2026-11-20' },
        { valor_centavos: 4000, vencimento: '2026-12-20' },
      ],
    });
    if (rec.statusCode !== 200) throw new Error(`receber falhou: ${rec.statusCode} ${rec.body}`);
    return { id, numero };
  }

  const contas = async (cli: Cliente) => ((await cli.get('/financeiro/contas-a-pagar')).json() as { contas: Conta[] }).contas;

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

  it('parcela de compra devolve número do pedido, nome do fornecedor e a parcela "k de n"', async () => {
    const l = await loja('Conta compra A');
    const nome = `Atelier ${randomUUID().slice(0, 8)}`;
    const ped = await pedidoRecebido(l, nome);
    const doPedido = (await contas(l.dono)).filter((c) => c.origem_id === ped.id);
    expect(doPedido).toHaveLength(2);
    for (const c of doPedido) {
      expect(c).toMatchObject({ origem_tipo: 'compra', pedido_numero: ped.numero, fornecedor_nome: nome, parcelas_total: 2 });
    }
    expect(doPedido.map((c) => [c.valor_centavos, c.parcela_numero]).sort()).toEqual([
      [4000, 2],
      [5000, 1],
    ]);
  });

  it('despesa manual não ganha pedido nem fornecedor', async () => {
    const l = await loja('Conta compra B');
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
    const { id } = criada.json() as { id: string };
    const c = (await contas(l.dono)).find((x) => x.id === id);
    expect(c).toMatchObject({ origem_tipo: 'despesa', descricao: desc });
    expect(c?.pedido_numero ?? null).toBeNull();
    expect(c?.fornecedor_nome ?? null).toBeNull();
    expect(c?.parcela_numero ?? null).toBeNull();
    expect(c?.parcelas_total ?? null).toBeNull();
  });

  it('a empresa B não vê as parcelas nem o fornecedor da empresa A', async () => {
    const a = await loja('Conta compra C1');
    const b = await loja('Conta compra C2');
    const nome = `Segredo ${randomUUID().slice(0, 8)}`;
    const ped = await pedidoRecebido(a, nome);
    const daB = await b.dono.get('/financeiro/contas-a-pagar');
    expect(daB.statusCode).toBe(200);
    expect(daB.body).not.toContain(nome);
    expect(daB.body).not.toContain(ped.id);
    expect((await contas(a.dono)).filter((c) => c.origem_id === ped.id)).toHaveLength(2);
  });
});
