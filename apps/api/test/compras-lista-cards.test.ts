import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../src/db.js';
import {
  Cliente,
  type EmpresaDeTeste,
  Relogio,
  adminPool,
  appDeTeste,
  loginAdmin,
  prepararEmpresa,
  semearAdmin,
} from './helpers.js';

// S33 · D8: a lista de pedidos traz nº de linhas e de peças para o card. Só ids criados aqui (L-0008).

interface Lado {
  dados: EmpresaDeTeste;
  dono: Cliente;
  categoria: string;
}

interface ItemDaLista {
  id: string;
  itens_linhas?: number;
  itens_pecas?: number;
}

describe('Compras: lista de pedidos para os cards (S33 · D8)', () => {
  let pool: pg.Pool;
  let owner: pg.Pool;
  let app: FastifyInstance;
  const relogio = new Relogio();
  let seq = 0;
  const zap = () => `119${String(60_000_000 + ++seq).padStart(8, '0')}`;
  let a: Lado;
  let b: Lado;

  async function montar(nome: string, admin: Cliente): Promise<Lado> {
    const p = await prepararEmpresa(app, admin, nome);
    const cat = await p.dono.post('/categorias', { nome: 'Sutiã', atributos: ['Bojo'], tipo: 'produto' });
    if (cat.statusCode !== 201) throw new Error(`categoria falhou: ${cat.statusCode} ${cat.body}`);
    return { dados: p.empresa, dono: p.dono, categoria: (cat.json() as { id: string }).id };
  }

  async function peca(lado: Lado): Promise<string> {
    const res = await lado.dono.post('/produtos', {
      nome: `Peça ${randomUUID().slice(0, 8)}`,
      categoria_id: lado.categoria,
      porte: 'slim',
      atributos: ['Bojo'],
      fornecedor: 'Texto antigo',
      custo_centavos: 4500,
      preco_centavos: 8990,
      skus: [{ tamanho: 'M', cor: 'Preto', estoque_inicial: 2, estoque_minimo: 1 }],
    });
    if (res.statusCode !== 201) throw new Error(`produto falhou: ${res.statusCode} ${res.body}`);
    return (res.json() as { skus: { id: string }[] }).skus[0]?.id as string;
  }

  async function pedido(lado: Lado, quantidades: number[]): Promise<string> {
    const f = await lado.dono.post('/fornecedores', { nome: `Forne ${randomUUID().slice(0, 6)}`, whatsapp: zap(), cnpj: null });
    const itens = [];
    for (const quantidade of quantidades) itens.push({ sku_id: await peca(lado), quantidade, custo_centavos: 4500 });
    const res = await lado.dono.post('/compras', { fornecedor_id: (f.json() as { id: string }).id, itens });
    if (res.statusCode !== 201) throw new Error(`pedido falhou: ${res.statusCode} ${res.body}`);
    return (res.json() as { id: string }).id;
  }

  const lista = async (lado: Lado) => ((await lado.dono.get('/compras')).json() as { pedidos: ItemDaLista[] }).pedidos;

  beforeAll(async () => {
    pool = createPool(process.env.DATABASE_URL_TEST as string, 8);
    owner = adminPool();
    app = await appDeTeste(pool, relogio);
    const admin = await loginAdmin(app, relogio, await semearAdmin(pool));
    a = await montar('Cards A', admin);
    b = await montar('Cards B', admin);
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
    await owner.end();
  });

  it('cada pedido da lista traz o número de linhas e a soma das peças', async () => {
    const id = await pedido(a, [2, 3]);
    const meu = (await lista(a)).find((p) => p.id === id);
    expect(meu).toMatchObject({ itens_linhas: 2, itens_pecas: 5 });
  });

  it('a empresa B não vê o pedido da A e conta só os próprios itens', async () => {
    const idA = await pedido(a, [4]);
    const idB = await pedido(b, [1, 1, 1]);
    const listaB = await lista(b);
    expect(listaB.map((p) => p.id)).not.toContain(idA);
    expect(listaB.find((p) => p.id === idB)).toMatchObject({ itens_linhas: 3, itens_pecas: 3 });
  });
});
