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

// S13b · H1: a API devolve `eixos` (slug, nome do eixo, valor) em cada SKU, na ordem da categoria (ADR 019/020).
// Só leitura de sku_valores; o Vendedor também recebe (não é dado de custo, RF-PRO-07).
interface EixoResp {
  slug: string;
  nome: string;
  valor: string;
}
interface SkuResp {
  id: string;
  codigo: string;
  tamanho: string;
  cor: string;
  eixos?: EixoResp[];
}
interface ProdutoResp {
  id: string;
  nome: string;
  skus: SkuResp[];
}

describe('Produtos: eixos de cada SKU na lista e nas sugestões da venda (S13b · H1)', () => {
  let pool: pg.Pool;
  let owner: pg.Pool;
  let app: FastifyInstance;
  let adminCli: Cliente;
  const relogio = new Relogio();

  interface Lado {
    dados: EmpresaDeTeste;
    dono: Cliente;
    vendedor: Cliente;
    cat3: string; // tamanho, cor, modelagem
    cat2: string; // tamanho, cor
    catLegado: string; // sem vínculos de eixo
  }

  async function montar(nome: string): Promise<Lado> {
    const p = await prepararEmpresa(app, adminCli, nome);
    const vendedor = await novoAparelho(app, p.empresa);
    const r = await vendedor.post('/acesso/pin', { usuario_id: p.vendedorId, pin: PIN_VENDEDOR });
    if (r.statusCode !== 200) throw new Error(`PIN do vendedor falhou: ${r.statusCode}`);

    const lista = (await p.dono.get('/eixos-grade')).json() as { eixos: { id: string; slug: string }[] };
    const tam = lista.eixos.find((e) => e.slug === 'tamanho');
    const cor = lista.eixos.find((e) => e.slug === 'cor');
    if (!tam || !cor) throw new Error('eixos de sistema ausentes');
    const mod = await p.dono.post('/eixos-grade', { nome: 'Modelagem', tipo_valor: 'texto' });
    if (mod.statusCode !== 201) throw new Error(`criar eixo: ${mod.statusCode} ${mod.body}`);
    const modId = (mod.json() as { id: string }).id;
    for (const [nomeV, codigo] of [['Slim', 'SLI'], ['Plus', 'PLU']] as const) {
      const v = await p.dono.post(`/eixos-grade/${modId}/valores`, { nome: nomeV, codigo });
      if (v.statusCode !== 201) throw new Error(`criar valor: ${v.statusCode} ${v.body}`);
    }

    const criarCat = async (n: string, eixos: { eixo_id: string; seq: number }[]) => {
      const c = await p.dono.post('/categorias', { nome: `${n} ${randomUUID().slice(0, 6)}`, atributos: [], tipo: 'produto' });
      if (c.statusCode !== 201) throw new Error(`criar categoria: ${c.statusCode} ${c.body}`);
      const id = (c.json() as { id: string }).id;
      const put = await p.dono.put(`/categorias/${id}/eixos`, { eixos });
      if (put.statusCode !== 204) throw new Error(`ligar eixos: ${put.statusCode} ${put.body}`);
      return id;
    };
    const cat3 = await criarCat('Tres eixos', [
      { eixo_id: tam.id, seq: 0 },
      { eixo_id: cor.id, seq: 1 },
      { eixo_id: modId, seq: 2 },
    ]);
    const cat2 = await criarCat('Dois eixos', [
      { eixo_id: tam.id, seq: 0 },
      { eixo_id: cor.id, seq: 1 },
    ]);
    const catLegado = await criarCat('Legado', []);
    return { dados: p.empresa, dono: p.dono, vendedor, cat3, cat2, catLegado };
  }

  const corpo = (categoria: string, skus: Record<string, unknown>[]) => ({
    nome: `Prod ${randomUUID().slice(0, 8)}`,
    categoria_id: categoria,
    atributos: [],
    fornecedor: null,
    custo_centavos: 4500,
    preco_centavos: 8990,
    skus,
  });
  const skuBase = (tamanho: string, cor: string, extras?: { slug: string; valor: string }[]) => ({
    tamanho,
    cor,
    estoque_inicial: 5,
    estoque_minimo: 1,
    ...(extras ? { extras } : {}),
  });
  async function criar(lado: Lado, categoria: string, skus: Record<string, unknown>[]) {
    const res = await lado.dono.post('/produtos', corpo(categoria, skus));
    if (res.statusCode !== 201) throw new Error(`criar produto falhou: ${res.statusCode} ${res.body}`);
    return res.json() as { id: string; skus: { id: string; codigo: string }[] };
  }
  const achar = async (cli: Cliente, id: string, codigo: string) => {
    const res = await cli.get(`/produtos?q=${encodeURIComponent(codigo)}`);
    return (res.json() as { produtos: ProdutoResp[] }).produtos.find((p) => p.id === id);
  };

  let a: Lado;
  let b: Lado;
  beforeAll(async () => {
    pool = createPool(process.env.DATABASE_URL_TEST as string, 12);
    owner = adminPool();
    app = await appDeTeste(pool, relogio);
    adminCli = await loginAdmin(app, relogio, await semearAdmin(pool));
    a = await montar('Eixos SKU A');
    b = await montar('Eixos SKU B');
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
    await owner.end();
  });

  const grade8 = () => {
    const out: Record<string, unknown>[] = [];
    for (const t of ['P', 'M']) for (const c of ['Preto', 'Branco']) for (const m of ['SLI', 'PLU']) out.push(skuBase(t, c, [{ slug: 'modelagem', valor: m }]));
    return out;
  };

  it('categoria de 3 eixos, 8 variações: cada SKU da lista traz os 3 valores, na ordem da categoria', async () => {
    const p = await criar(a, a.cat3, grade8());
    const produto = await achar(a.dono, p.id, p.skus[0]?.codigo as string);
    expect(produto?.skus).toHaveLength(8);
    for (const s of produto?.skus ?? []) {
      expect(s.eixos?.map((e) => e.slug)).toEqual(['tamanho', 'cor', 'modelagem']);
      expect(s.eixos?.map((e) => e.nome)).toEqual(['Tamanho', 'Cor', 'Modelagem']);
      expect(s.eixos?.[0]?.valor).toBe(s.tamanho);
      expect(s.eixos?.[1]?.valor).toBe(s.cor);
      expect(['Slim', 'Plus']).toContain(s.eixos?.[2]?.valor);
    }
    // as 8 combinações de tamanho+cor+modelagem são todas distintas
    const combos = new Set((produto?.skus ?? []).map((s) => (s.eixos ?? []).map((e) => e.valor).join('|')));
    expect(combos.size).toBe(8);
  });

  it('produto de 2 eixos: 2 valores por SKU', async () => {
    const p = await criar(a, a.cat2, [skuBase('P', 'Preto'), skuBase('M', 'Preto')]);
    const produto = await achar(a.dono, p.id, p.skus[0]?.codigo as string);
    for (const s of produto?.skus ?? []) expect(s.eixos?.map((e) => e.slug)).toEqual(['tamanho', 'cor']);
  });

  it('produto legado sem sku_valores: SKU sem eixos (vazio ou ausente), tamanho e cor continuam nas colunas', async () => {
    // estoque 0: fora das sugestões da venda, que só trazem peça com saldo
    const p = await criar(a, a.cat2, [{ ...skuBase('G', 'Azul'), estoque_inicial: 0 }]);
    await owner.query('DELETE FROM sku_valores WHERE sku_id = $1', [p.skus[0]?.id]);
    const produto = await achar(a.dono, p.id, p.skus[0]?.codigo as string);
    const s = produto?.skus[0];
    expect(s?.tamanho).toBe('G');
    expect(s?.cor).toBe('Azul');
    expect(s?.eixos ?? []).toEqual([]);
  });

  it('Vendedor também recebe eixos na lista', async () => {
    const p = await criar(a, a.cat3, [skuBase('P', 'Rosa', [{ slug: 'modelagem', valor: 'PLU' }])]);
    const produto = await achar(a.vendedor, p.id, p.skus[0]?.codigo as string);
    expect(produto?.skus[0]?.eixos?.map((e) => `${e.slug}=${e.valor}`)).toEqual(['tamanho=P', 'cor=Rosa', 'modelagem=Plus']);
  });

  it('sugestões da venda também trazem eixos (Dono e Vendedor)', async () => {
    const p = await criar(a, a.cat3, [skuBase('GG', 'Verde', [{ slug: 'modelagem', valor: 'SLI' }])]);
    for (const cli of [a.dono, a.vendedor]) {
      const res = await cli.get('/produtos/sugestoes-venda');
      expect(res.statusCode).toBe(200);
      const todos = (res.json() as { produtos: ProdutoResp[] }).produtos;
      const skus = todos.flatMap((x) => x.skus);
      expect(skus.length).toBeGreaterThan(0);
      // todo produto desta empresa foi criado com valores de eixo: nenhuma sugestão pode vir sem eixos
      for (const s of skus) expect(s.eixos?.length).toBeGreaterThanOrEqual(2);
      // a sugestão é limitada; se o SKU recém-criado entrou, traz os 3 valores na ordem da categoria
      const novo = skus.find((s) => s.id === p.skus[0]?.id);
      if (novo) expect(novo.eixos?.map((e) => e.valor)).toEqual(['GG', 'Verde', 'Slim']);
    }
  });

  it('isolamento: a outra empresa não vê o produto nem os valores de eixo', async () => {
    const p = await criar(a, a.cat3, [skuBase('P', 'Cinza', [{ slug: 'modelagem', valor: 'SLI' }])]);
    expect(await achar(b.dono, p.id, p.skus[0]?.codigo as string)).toBeUndefined();
    const pb = await criar(b, b.cat3, [skuBase('P', 'Cinza', [{ slug: 'modelagem', valor: 'PLU' }])]);
    const produtoB = await achar(b.dono, pb.id, pb.skus[0]?.codigo as string);
    expect(produtoB?.skus[0]?.eixos?.map((e) => e.valor)).toEqual(['P', 'Cinza', 'Plus']);
  });

  it('medida: a lista de ~50 SKUs responde sem regressão grosseira', async () => {
    const skus: Record<string, unknown>[] = [];
    const tamanhos = ['PP', 'P', 'M', 'G', 'GG'];
    const cores = ['Preto', 'Branco', 'Rosa', 'Azul', 'Verde'];
    for (const t of tamanhos) for (const c of cores) for (const m of ['SLI', 'PLU']) skus.push(skuBase(t, c, [{ slug: 'modelagem', valor: m }]));
    const p = await criar(a, a.cat3, skus);
    const codigo = p.skus[0]?.codigo as string;
    const amostras: number[] = [];
    for (let i = 0; i < 15; i++) {
      const t0 = performance.now();
      const res = await a.dono.get(`/produtos?q=${encodeURIComponent(codigo)}`);
      amostras.push(performance.now() - t0);
      expect(res.statusCode).toBe(200);
    }
    amostras.sort((x, y) => x - y);
    const mediana = amostras[Math.floor(amostras.length / 2)] as number;
    process.stderr.write(`MEDIDA lista com ${skus.length} SKUs: mediana ${mediana.toFixed(1)} ms, max ${(amostras.at(-1) as number).toFixed(1)} ms\n`);
    expect(mediana).toBeLessThan(500);
  });
});
