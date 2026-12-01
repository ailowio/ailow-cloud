import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../src/db.js';
import {
  Cliente,
  type EmpresaDeTeste,
  PIN_VENDEDOR,
  Relogio,
  adminPool,
  appDeTeste,
  loginAdmin,
  novoAparelho,
  prepararEmpresa,
  semearAdmin,
} from './helpers.js';

// PR04 / ADR 020 (D-P1, D-P2): porte opcional e custo por variação (SKU). RF-PRO-07: custo só ao Dono.
interface SkuResp {
  id: string;
  codigo: string;
  custo_centavos?: number | null;
  custo_efetivo_centavos?: number;
}
interface ProdutoResp {
  id: string;
  porte: string | null;
  custo_centavos?: number;
  skus: SkuResp[];
}

describe('Produtos: modelagem opcional e custo por variação (PR04)', () => {
  let pool: pg.Pool;
  let owner: pg.Pool;
  let app: FastifyInstance;
  let adminCli: Cliente;
  const relogio = new Relogio();

  interface Lado {
    dados: EmpresaDeTeste;
    dono: Cliente;
    vendedor: Cliente;
    categoria: string;
  }
  async function montar(nome: string): Promise<Lado> {
    const p = await prepararEmpresa(app, adminCli, nome);
    const vendedor = await novoAparelho(app, p.empresa);
    const r = await vendedor.post('/acesso/pin', { usuario_id: p.vendedorId, pin: PIN_VENDEDOR });
    if (r.statusCode !== 200) throw new Error(`PIN do vendedor falhou: ${r.statusCode}`);
    const cat = await p.dono.post('/categorias', { nome: 'Sutiã', atributos: ['Bojo'], tipo: 'produto' });
    if (cat.statusCode !== 201) throw new Error(`criar categoria falhou: ${cat.statusCode} ${cat.body}`);
    return { dados: p.empresa, dono: p.dono, vendedor, categoria: (cat.json() as { id: string }).id };
  }

  const sku = (extra: Record<string, unknown> = {}) => ({ tamanho: 'M', cor: 'Preto', estoque_inicial: 5, estoque_minimo: 2, ...extra });
  const corpoBase = (lado: Lado, extra: Record<string, unknown> = {}) => ({
    nome: `Modelo ${randomUUID().slice(0, 8)}`,
    categoria_id: lado.categoria,
    atributos: [],
    fornecedor: null,
    custo_centavos: 4500,
    preco_centavos: 8990,
    skus: [sku()],
    ...extra,
  });
  async function criar(lado: Lado, extra: Record<string, unknown> = {}) {
    const res = await lado.dono.post('/produtos', corpoBase(lado, extra));
    if (res.statusCode !== 201) throw new Error(`criar produto falhou: ${res.statusCode} ${res.body}`);
    return res.json() as { id: string; skus: { id: string; codigo: string }[] };
  }
  const achar = async (cli: Cliente, codigo: string) => {
    const res = await cli.get(`/produtos?q=${encodeURIComponent(codigo)}`);
    const produtos = (res.json() as { produtos: ProdutoResp[] }).produtos;
    return { texto: res.body, produto: produtos.find((p) => p.skus.some((s) => s.codigo === codigo)) };
  };

  let a: Lado;
  let b: Lado;

  beforeAll(async () => {
    pool = createPool(process.env.DATABASE_URL_TEST as string, 12);
    owner = adminPool();
    app = await appDeTeste(pool, relogio);
    adminCli = await loginAdmin(app, relogio, await semearAdmin(pool));
    a = await montar('Modelagem A');
    b = await montar('Modelagem B');
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
    await owner.end();
  });

  describe('porte opcional (D-P1)', () => {
    it('cria produto sem porte: 201 e a lista devolve porte nulo', async () => {
      const p = await criar(a);
      const { produto } = await achar(a.dono, p.skus[0]?.codigo as string);
      expect(produto?.porte).toBeNull();
    });

    it('cria produto com porte (legado): continua valendo', async () => {
      const p = await criar(a, { porte: 'plus' });
      const { produto } = await achar(a.dono, p.skus[0]?.codigo as string);
      expect(produto?.porte).toBe('plus');
    });

    it('porte inventado continua recusado com 400', async () => {
      const res = await a.dono.post('/produtos', corpoBase(a, { porte: 'medio' }));
      expect(res.statusCode).toBe(400);
    });

    it('editar sem informar porte mantém o valor antigo; porte null limpa', async () => {
      const p = await criar(a, { porte: 'slim' });
      const codigo = p.skus[0]?.codigo as string;
      const { produto: antes } = await achar(a.dono, codigo);
      const edicao = {
        nome: `Editado ${randomUUID().slice(0, 8)}`,
        categoria_id: a.categoria,
        atributos: [],
        fornecedor: null,
        custo_centavos: 4500,
        preco_centavos: 8990,
      };
      expect((await a.dono.put(`/produtos/${antes?.id}`, edicao)).statusCode).toBe(200);
      expect((await achar(a.dono, codigo)).produto?.porte).toBe('slim');
      expect((await a.dono.put(`/produtos/${antes?.id}`, { ...edicao, porte: null })).statusCode).toBe(200);
      expect((await achar(a.dono, codigo)).produto?.porte).toBeNull();
    });
  });

  describe('custo por variação (D-P2)', () => {
    it('SKU sem custo próprio herda o do produto; com custo próprio usa o seu', async () => {
      const p = await criar(a, {
        custo_centavos: 4500,
        skus: [sku({ tamanho: 'P' }), sku({ tamanho: 'G', custo_centavos: 5200 })],
      });
      const { produto } = await achar(a.dono, p.skus[0]?.codigo as string);
      const porCodigo = new Map(produto?.skus.map((s) => [s.codigo, s]));
      const herda = porCodigo.get(p.skus[0]?.codigo as string);
      const proprio = porCodigo.get(p.skus[1]?.codigo as string);
      expect(herda).toMatchObject({ custo_centavos: null, custo_efetivo_centavos: 4500 });
      expect(proprio).toMatchObject({ custo_centavos: 5200, custo_efetivo_centavos: 5200 });
    });

    it('o Dono edita o custo do SKU e volta a herdar com null; o banco guarda o valor', async () => {
      const p = await criar(a);
      const skuId = p.skus[0]?.id as string;
      const codigo = p.skus[0]?.codigo as string;
      expect((await a.dono.put(`/skus/${skuId}/custo`, { custo_centavos: 6100 })).statusCode).toBe(200);
      const guardado = await owner.query('SELECT custo_centavos FROM skus WHERE id = $1', [skuId]);
      expect(guardado.rows[0].custo_centavos).toBe(6100);
      expect((await achar(a.dono, codigo)).produto?.skus[0]).toMatchObject({ custo_efetivo_centavos: 6100 });
      expect((await a.dono.put(`/skus/${skuId}/custo`, { custo_centavos: null })).statusCode).toBe(200);
      expect((await achar(a.dono, codigo)).produto?.skus[0]).toMatchObject({ custo_centavos: null, custo_efetivo_centavos: 4500 });
    });

    it.each([
      ['negativo', { custo_centavos: -1 }],
      ['fracionado', { custo_centavos: 10.5 }],
      ['acima do teto', { custo_centavos: 2_000_000_001 }],
      ['ausente', {}],
    ])('custo do SKU %s devolve 400', async (_n, corpo) => {
      const p = await criar(a);
      expect((await a.dono.put(`/skus/${p.skus[0]?.id}/custo`, corpo)).statusCode).toBe(400);
    });

    it('criar com custo de SKU negativo devolve 400', async () => {
      const res = await a.dono.post('/produtos', corpoBase(a, { skus: [sku({ custo_centavos: -5 })] }));
      expect(res.statusCode).toBe(400);
    });

    it('o Vendedor não recebe custo de SKU (nem o efetivo) e não consegue editá-lo', async () => {
      const p = await criar(a, { skus: [sku({ custo_centavos: 7777 })] });
      const codigo = p.skus[0]?.codigo as string;
      const { texto, produto } = await achar(a.vendedor, codigo);
      expect(produto).toBeDefined();
      expect(texto).not.toContain('custo');
      expect(texto).not.toContain('7777');
      expect((await a.vendedor.put(`/skus/${p.skus[0]?.id}/custo`, { custo_centavos: 1 })).statusCode).toBe(403);
      const sug = await a.vendedor.get('/produtos/sugestoes-venda');
      expect(sug.body).not.toContain('custo');
    });

    it('isolamento: o Dono de outra empresa não edita (404) nem vê o custo do SKU', async () => {
      const p = await criar(a, { skus: [sku({ custo_centavos: 7001 })] });
      const res = await b.dono.put(`/skus/${p.skus[0]?.id}/custo`, { custo_centavos: 1 });
      expect(res.statusCode).toBe(404);
      const intacto = await owner.query('SELECT custo_centavos FROM skus WHERE id = $1', [p.skus[0]?.id]);
      expect(intacto.rows[0].custo_centavos).toBe(7001);
      const visto = await achar(b.dono, p.skus[0]?.codigo as string);
      expect(visto.produto).toBeUndefined();
    });

    it('sem sessão devolve 401', async () => {
      expect((await new Cliente(app).put(`/skus/${randomUUID()}/custo`, { custo_centavos: 1 })).statusCode).toBe(401);
    });
  });
});
