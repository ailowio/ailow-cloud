import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool, withEmpresa } from '../src/db.js';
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

// PR05 / D-P3: tabela de medidas (cm) por empresa. Dono grava (substitui tudo), Vendedor só lê; RLS isola empresas.
describe('Medidas por tamanho (tabela da empresa)', () => {
  let pool: pg.Pool;
  let owner: pg.Pool;
  let app: FastifyInstance;
  let adminCli: Cliente;
  const relogio = new Relogio();

  interface Lado {
    dados: EmpresaDeTeste;
    dono: Cliente;
    vendedor: Cliente;
  }

  async function montar(nome: string): Promise<Lado> {
    const p = await prepararEmpresa(app, adminCli, nome);
    const vendedor = await novoAparelho(app, p.empresa);
    const r = await vendedor.post('/acesso/pin', { usuario_id: p.vendedorId, pin: PIN_VENDEDOR });
    if (r.statusCode !== 200) throw new Error(`PIN falhou: ${r.statusCode}`);
    return { dados: p.empresa, dono: p.dono, vendedor };
  }

  let a: Lado;
  let b: Lado;

  const tabelaA = {
    itens: [
      { tamanho: 'PP', medida: 'busto', min_cm: 77, max_cm: 82 },
      { tamanho: 'PP', medida: 'embaixo_busto', min_cm: 56, max_cm: 61 },
      { tamanho: 'P', medida: 'cintura', min_cm: 54, max_cm: 61 },
      { tamanho: 'P', medida: 'quadril', min_cm: 76, max_cm: 86 },
    ],
  };

  beforeAll(async () => {
    pool = createPool(process.env.DATABASE_URL_TEST as string);
    owner = adminPool();
    app = await appDeTeste(pool, relogio);
    adminCli = await loginAdmin(app, relogio, await semearAdmin(pool));
    a = await montar('Medidas A');
    b = await montar('Medidas B');
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
    await owner.end();
  });

  it('empresa nova: GET devolve lista vazia', async () => {
    const r = await a.dono.get('/produtos/medidas-tamanho');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ itens: [] });
  });

  it('Vendedor lê mas não grava (403)', async () => {
    expect((await a.vendedor.get('/produtos/medidas-tamanho')).statusCode).toBe(200);
    const r = await a.vendedor.put('/produtos/medidas-tamanho', tabelaA);
    expect(r.statusCode).toBe(403);
  });

  it('sem sessão: 401', async () => {
    const anon = new Cliente(app);
    expect((await anon.get('/produtos/medidas-tamanho')).statusCode).toBe(401);
    expect((await anon.put('/produtos/medidas-tamanho', tabelaA)).statusCode).toBe(401);
  });

  it('Dono grava (PUT 200) e lê o mesmo, na ordem enviada; novo PUT substitui a tabela inteira', async () => {
    const put = await a.dono.put('/produtos/medidas-tamanho', tabelaA);
    expect(put.statusCode).toBe(200);
    expect(put.json()).toEqual(tabelaA);
    expect((await a.dono.get('/produtos/medidas-tamanho')).json()).toEqual(tabelaA);
    expect((await a.vendedor.get('/produtos/medidas-tamanho')).json()).toEqual(tabelaA);

    const nova = { itens: [{ tamanho: 'M', medida: 'busto', min_cm: 88, max_cm: 92 }] };
    expect((await a.dono.put('/produtos/medidas-tamanho', nova)).statusCode).toBe(200);
    expect((await a.dono.get('/produtos/medidas-tamanho')).json()).toEqual(nova);

    expect((await a.dono.put('/produtos/medidas-tamanho', { itens: [] })).statusCode).toBe(200);
    expect((await a.dono.get('/produtos/medidas-tamanho')).json()).toEqual({ itens: [] });
  });

  it('validação: min > max, fora de 0-300, decimal, medida desconhecida, tamanho inválido e duplicata dão 400 sem gravar nada', async () => {
    expect((await a.dono.put('/produtos/medidas-tamanho', tabelaA)).statusCode).toBe(200);
    const ruins = [
      { tamanho: 'M', medida: 'busto', min_cm: 90, max_cm: 80 },
      { tamanho: 'M', medida: 'busto', min_cm: -1, max_cm: 80 },
      { tamanho: 'M', medida: 'busto', min_cm: 10, max_cm: 301 },
      { tamanho: 'M', medida: 'busto', min_cm: 10.5, max_cm: 20 },
      { tamanho: 'M', medida: 'ombro', min_cm: 10, max_cm: 20 },
      { tamanho: 'MUITO', medida: 'busto', min_cm: 10, max_cm: 20 },
      { tamanho: '', medida: 'busto', min_cm: 10, max_cm: 20 },
    ];
    for (const item of ruins) {
      const r = await a.dono.put('/produtos/medidas-tamanho', { itens: [item] });
      expect(r.statusCode, JSON.stringify(item)).toBe(400);
    }
    const dup = await a.dono.put('/produtos/medidas-tamanho', {
      itens: [
        { tamanho: 'M', medida: 'busto', min_cm: 1, max_cm: 2 },
        { tamanho: 'm', medida: 'busto', min_cm: 3, max_cm: 4 },
      ],
    });
    expect(dup.statusCode).toBe(400);
    // limites aceitos: 0 e 300, min = max
    const limites = { itens: [{ tamanho: 'G', medida: 'cintura', min_cm: 0, max_cm: 300 }, { tamanho: 'GG', medida: 'cintura', min_cm: 70, max_cm: 70 }] };
    expect((await a.dono.put('/produtos/medidas-tamanho', limites)).statusCode).toBe(200);
    // a tabela anterior não foi tocada pelos 400: regrava e confere
    expect((await a.dono.put('/produtos/medidas-tamanho', tabelaA)).statusCode).toBe(200);
    expect((await a.dono.get('/produtos/medidas-tamanho')).json()).toEqual(tabelaA);
  });

  it('tamanho em minúsculas é normalizado para maiúsculas', async () => {
    const r = await a.dono.put('/produtos/medidas-tamanho', { itens: [{ tamanho: 'xg', medida: 'quadril', min_cm: 111, max_cm: 118 }] });
    expect(r.statusCode).toBe(200);
    expect((r.json() as { itens: { tamanho: string }[] }).itens[0]?.tamanho).toBe('XG');
  });

  it('duas empresas não vazam: o PUT da A não aparece na B e o da B não apaga o da A', async () => {
    expect((await a.dono.put('/produtos/medidas-tamanho', tabelaA)).statusCode).toBe(200);
    expect((await b.dono.get('/produtos/medidas-tamanho')).json()).toEqual({ itens: [] });
    const deB = { itens: [{ tamanho: '52', medida: 'busto', min_cm: 113, max_cm: 117 }] };
    expect((await b.dono.put('/produtos/medidas-tamanho', deB)).statusCode).toBe(200);
    expect((await a.dono.get('/produtos/medidas-tamanho')).json()).toEqual(tabelaA);
    expect((await b.vendedor.get('/produtos/medidas-tamanho')).json()).toEqual(deB);
  });

  describe('banco (ADR 002)', () => {
    it('RLS ligada e forçada, com a política isolamento_empresa', async () => {
      const r = await owner.query(
        `SELECT c.relrowsecurity, c.relforcerowsecurity,
                (SELECT count(*)::int FROM pg_policies p WHERE p.tablename = c.relname AND p.policyname = 'isolamento_empresa') AS politicas
           FROM pg_class c WHERE c.relname = 'medidas_tamanho'`,
      );
      expect(r.rows[0]).toEqual({ relrowsecurity: true, relforcerowsecurity: true, politicas: 1 });
    });

    it('no contexto da empresa B, as medidas da A não aparecem nem podem ser apagadas', async () => {
      const lidas = await withEmpresa(pool, b.dados.empresaId, (c) =>
        c.query('SELECT empresa_id FROM medidas_tamanho'),
      );
      expect(lidas.rows.filter((x) => x.empresa_id === a.dados.empresaId)).toEqual([]);
      const apagadas = await withEmpresa(pool, b.dados.empresaId, (c) =>
        c.query('DELETE FROM medidas_tamanho WHERE empresa_id = $1', [a.dados.empresaId]),
      );
      expect(apagadas.rowCount).toBe(0);
      expect((await a.dono.get('/produtos/medidas-tamanho')).json()).toEqual(tabelaA);
    });

    it('a política barra gravar linha de outra empresa', async () => {
      await expect(
        withEmpresa(pool, b.dados.empresaId, (c) =>
          c.query(
            `INSERT INTO medidas_tamanho (empresa_id, tamanho, medida, min_cm, max_cm) VALUES ($1, 'P', 'busto', 1, 2)`,
            [a.dados.empresaId],
          ),
        ),
      ).rejects.toThrow(/row-level security/);
    });

    it('CHECKs do banco: medida desconhecida e min > max são recusados', async () => {
      await expect(
        withEmpresa(pool, a.dados.empresaId, (c) =>
          c.query(
            `INSERT INTO medidas_tamanho (empresa_id, tamanho, medida, min_cm, max_cm) VALUES ($1, 'P', 'ombro', 1, 2)`,
            [a.dados.empresaId],
          ),
        ),
      ).rejects.toThrow(/check/);
      await expect(
        withEmpresa(pool, a.dados.empresaId, (c) =>
          c.query(
            `INSERT INTO medidas_tamanho (empresa_id, tamanho, medida, min_cm, max_cm) VALUES ($1, 'P', 'busto', 9, 2)`,
            [a.dados.empresaId],
          ),
        ),
      ).rejects.toThrow(/check/);
    });

    it('o papel da aplicação não altera linha existente (sem UPDATE): o PUT substitui', async () => {
      await expect(
        withEmpresa(pool, a.dados.empresaId, (c) => c.query('UPDATE medidas_tamanho SET max_cm = 1')),
      ).rejects.toThrow(/permission denied/);
    });
  });
});
