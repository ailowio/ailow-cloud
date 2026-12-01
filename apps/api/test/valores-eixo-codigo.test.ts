import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../src/db.js';
import {
  type Cliente,
  Relogio,
  adminPool,
  appDeTeste,
  loginAdmin,
  prepararEmpresa,
  semearAdmin,
} from './helpers.js';

// PR14a / ADR 020 (adendo): valor de eixo texto pode ter nome longo (até 30) se tiver código de 1 a 3 caracteres,
// e o código é o sufixo do QR. Sem código, a regra antiga (1 a 3 letras/números) continua valendo.
describe('Valores de eixo com código na etiqueta (PR14a)', () => {
  let pool: pg.Pool;
  let owner: pg.Pool;
  let app: FastifyInstance;
  let adminCli: Cliente;
  const relogio = new Relogio();

  interface Lado {
    dono: Cliente;
    categoria: string;
    eixoId: string;
  }
  async function montar(nome: string): Promise<Lado> {
    const p = await prepararEmpresa(app, adminCli, nome);
    const cat = await p.dono.post('/categorias', { nome: 'Sutiã', atributos: [], tipo: 'produto' });
    if (cat.statusCode !== 201) throw new Error(`categoria: ${cat.statusCode} ${cat.body}`);
    const eixo = await p.dono.post('/eixos-grade', { nome: 'Modelagem', tipo_valor: 'texto' });
    if (eixo.statusCode !== 201) throw new Error(`eixo: ${eixo.statusCode} ${eixo.body}`);
    return { dono: p.dono, categoria: (cat.json() as { id: string }).id, eixoId: (eixo.json() as { id: string }).id };
  }

  let a: Lado;
  let b: Lado;

  beforeAll(async () => {
    pool = createPool(process.env.DATABASE_URL_TEST as string, 12);
    owner = adminPool();
    app = await appDeTeste(pool, relogio);
    adminCli = await loginAdmin(app, relogio, await semearAdmin(pool));
    a = await montar('Codigo A');
    b = await montar('Codigo B');
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
    await owner.end();
  });

  const valores = async (l: Lado) => {
    const r = await l.dono.get('/eixos-grade');
    const eixo = (r.json() as { eixos: { id: string; valores: { id: string; nome: string; codigo?: string | null; ativa: boolean }[] }[] }).eixos.find(
      (e) => e.id === l.eixoId,
    );
    return eixo?.valores ?? [];
  };

  it('cria "Slim" com código SLI e a leitura devolve o código; sem código o valor curto segue valendo', async () => {
    const r = await a.dono.post(`/eixos-grade/${a.eixoId}/valores`, { nome: 'Slim', codigo: 'sli' });
    expect(r.statusCode).toBe(201);
    expect((await a.dono.post(`/eixos-grade/${a.eixoId}/valores`, { nome: 'Plus', codigo: 'PLU' })).statusCode).toBe(201);
    expect((await a.dono.post(`/eixos-grade/${a.eixoId}/valores`, { nome: 'X' })).statusCode).toBe(201);
    const lidos = await valores(a);
    expect(lidos.find((v) => v.nome === 'Slim')?.codigo).toBe('SLI');
    expect(lidos.find((v) => v.nome === 'X')?.codigo ?? null).toBeNull();
  });

  it('nome longo sem código continua 400; código inválido ou em eixo de cor/tamanho é 400', async () => {
    expect((await a.dono.post(`/eixos-grade/${a.eixoId}/valores`, { nome: 'Slimzinho' })).statusCode).toBe(400);
    expect((await a.dono.post(`/eixos-grade/${a.eixoId}/valores`, { nome: 'Longo', codigo: 'ABCD' })).statusCode).toBe(400);
    expect((await a.dono.post(`/eixos-grade/${a.eixoId}/valores`, { nome: 'Longo', codigo: 'a-b' })).statusCode).toBe(400);
    const eixos = (await a.dono.get('/eixos-grade')).json() as { eixos: { id: string; slug: string }[] };
    const tam = eixos.eixos.find((e) => e.slug === 'tamanho');
    expect((await a.dono.post(`/eixos-grade/${tam?.id}/valores`, { nome: 'GGG', codigo: 'GGG' })).statusCode).toBe(400);
  });

  it('código repetido no mesmo eixo é 409 (mesmo em maiúsculas/minúsculas)', async () => {
    const r = await a.dono.post(`/eixos-grade/${a.eixoId}/valores`, { nome: 'Slender', codigo: 'SLI' });
    expect(r.statusCode).toBe(409);
  });

  it('o código não muda: alterar o valor (desativar) mantém o nome longo e o código', async () => {
    const slim = (await valores(a)).find((v) => v.nome === 'Slim');
    const put = await a.dono.put(`/eixos-grade/valores/${slim?.id}`, { nome: 'Slim', amostra: null, ativa: false });
    expect(put.statusCode).toBe(204);
    const depois = (await valores(a)).find((v) => v.nome === 'Slim');
    expect(depois).toMatchObject({ ativa: false, codigo: 'SLI' });
    await a.dono.put(`/eixos-grade/valores/${slim?.id}`, { nome: 'Slim', amostra: null, ativa: true });
  });

  it('produto com o eixo ligado gera códigos ...-SLI e ...-PLU (o extra referencia o valor pelo código)', async () => {
    const eixos = (await a.dono.get('/eixos-grade')).json() as { eixos: { id: string; slug: string }[] };
    const tam = eixos.eixos.find((e) => e.slug === 'tamanho');
    const cor = eixos.eixos.find((e) => e.slug === 'cor');
    const put = await a.dono.put(`/categorias/${a.categoria}/eixos`, {
      eixos: [
        { eixo_id: tam?.id, seq: 0 },
        { eixo_id: cor?.id, seq: 1 },
        { eixo_id: a.eixoId, seq: 2 },
      ],
    });
    expect(put.statusCode).toBe(204);
    const sku = (valor: string) => ({
      tamanho: 'M',
      cor: 'Preto',
      estoque_inicial: 1,
      estoque_minimo: 0,
      extras: [{ slug: 'modelagem', valor }],
    });
    const res = await a.dono.post('/produtos', {
      nome: 'Com modelagem',
      categoria_id: a.categoria,
      atributos: [],
      fornecedor: null,
      custo_centavos: 100,
      preco_centavos: 200,
      skus: [sku('SLI'), sku('plu')],
    });
    expect(res.statusCode).toBe(201);
    const codigos = (res.json() as { skus: { codigo: string }[] }).skus.map((s) => s.codigo);
    expect(codigos[0]).toMatch(/-SLI$/);
    expect(codigos[1]).toMatch(/-PLU$/);
    // Nenhum valor novo nasceu: "PLU" resolveu o valor existente "Plus" (não criou um "PLU" sem código).
    const lidos = await valores(a);
    expect(lidos.filter((v) => v.nome === 'Plus')).toHaveLength(1);
    expect(lidos.filter((v) => v.nome === 'PLU')).toHaveLength(0);
  });

  it('isolamento: o código SLI é livre na outra empresa e os valores de uma não aparecem na outra', async () => {
    expect((await b.dono.post(`/eixos-grade/${b.eixoId}/valores`, { nome: 'Slim', codigo: 'SLI' })).statusCode).toBe(201);
    const naB = await valores(b);
    expect(naB).toHaveLength(1);
    const cruzado = await b.dono.post(`/eixos-grade/${a.eixoId}/valores`, { nome: 'Intruso', codigo: 'INT' });
    expect(cruzado.statusCode).toBe(404);
  });
});
