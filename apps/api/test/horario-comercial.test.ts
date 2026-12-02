import { HORARIO_COMERCIAL_PADRAO } from '@ailow/shared';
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

// S26 / F1 / D-G7 (ADR 022): horário comercial por dia da semana, guardado na empresa.
// Só afirma sobre as empresas criadas aqui (L-0008): roda em paralelo no mesmo Postgres.
describe('horário comercial da empresa', () => {
  let pool: pg.Pool;
  let owner: pg.Pool;
  let app: FastifyInstance;
  let a: { dados: EmpresaDeTeste; dono: Cliente; vendedor: Cliente };
  let b: { dados: EmpresaDeTeste; dono: Cliente; vendedor: Cliente };

  async function montar(adminCli: Cliente, nome: string) {
    const p = await prepararEmpresa(app, adminCli, nome);
    const vendedor = await novoAparelho(app, p.empresa);
    const r = await vendedor.post('/acesso/pin', { usuario_id: p.vendedorId, pin: PIN_VENDEDOR });
    if (r.statusCode !== 200) throw new Error(`PIN do vendedor falhou: ${r.statusCode}`);
    return { dados: p.empresa, dono: p.dono, vendedor };
  }

  const comSabado = (abre: string, fecha: string) => ({
    dias: HORARIO_COMERCIAL_PADRAO.map((d, i) => (i === 6 ? { abre, fecha } : d)),
  });

  beforeAll(async () => {
    pool = createPool(process.env.DATABASE_URL_TEST as string);
    owner = adminPool();
    const relogio = new Relogio();
    app = await appDeTeste(pool, relogio);
    const adminCli = await loginAdmin(app, relogio, await semearAdmin(pool));
    a = await montar(adminCli, 'Horario A');
    b = await montar(adminCli, 'Horario B');
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
    await owner.end();
  });

  it('empresa nova lê o padrão: domingo fechado, segunda a sábado 09:00–17:00', async () => {
    const res = await a.dono.get('/empresa/horario-comercial');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ dias: HORARIO_COMERCIAL_PADRAO });
    expect(res.json().dias[0]).toEqual({ fechado: true });
    expect(res.json().dias[1]).toEqual({ abre: '09:00', fecha: '17:00' });
    expect(res.json().dias[6]).toEqual({ abre: '09:00', fecha: '17:00' });
  });

  it('o padrão do banco (empresas já existentes) é o mesmo do contrato', async () => {
    const r = await owner.query('SELECT horario_comercial FROM empresas WHERE id = $1', [a.dados.empresaId]);
    expect(r.rows[0].horario_comercial).toEqual(HORARIO_COMERCIAL_PADRAO);
  });

  it('Dono grava e lê de volta; o Vendedor também lê', async () => {
    const corpo = comSabado('09:00', '13:00');
    const put = await a.dono.put('/empresa/horario-comercial', corpo);
    expect(put.statusCode).toBe(200);
    expect(put.json()).toEqual(corpo);
    expect((await a.dono.get('/empresa/horario-comercial')).json()).toEqual(corpo);
    const vend = await a.vendedor.get('/empresa/horario-comercial');
    expect(vend.statusCode).toBe(200);
    expect(vend.json()).toEqual(corpo);
  });

  it('Dono pode abrir o domingo e fechar outro dia', async () => {
    const dias = HORARIO_COMERCIAL_PADRAO.map((d, i) => (i === 0 ? { abre: '10:15', fecha: '12:45' } : i === 3 ? { fechado: true } : d));
    const res = await a.dono.put('/empresa/horario-comercial', { dias });
    expect(res.statusCode).toBe(200);
    expect((await a.dono.get('/empresa/horario-comercial')).json()).toEqual({ dias });
  });

  it('Vendedor não grava (403) e sem sessão é 401; nada muda', async () => {
    const antes = (await a.dono.get('/empresa/horario-comercial')).json();
    expect((await a.vendedor.put('/empresa/horario-comercial', comSabado('08:00', '12:00'))).statusCode).toBe(403);
    const anonimo = new Cliente(app);
    expect((await anonimo.get('/empresa/horario-comercial')).statusCode).toBe(401);
    expect((await anonimo.put('/empresa/horario-comercial', comSabado('08:00', '12:00'))).statusCode).toBe(401);
    expect((await a.dono.get('/empresa/horario-comercial')).json()).toEqual(antes);
  });

  it.each([
    ['abre depois de fecha', comSabado('17:00', '09:00')],
    ['abre igual a fecha', comSabado('09:00', '09:00')],
    ['minuto fora do passo de 15', comSabado('09:10', '17:00')],
    ['hora sem zero à esquerda', comSabado('9:00', '17:00')],
    ['hora 24', comSabado('09:00', '24:00')],
    ['só 6 dias', { dias: HORARIO_COMERCIAL_PADRAO.slice(0, 6) }],
    ['8 dias', { dias: [...HORARIO_COMERCIAL_PADRAO, { fechado: true }] }],
    ['sem o campo dias', {}],
    ['dia sem abre/fecha nem fechado', { dias: HORARIO_COMERCIAL_PADRAO.map((d, i) => (i === 2 ? {} : d)) }],
  ])('rejeita com 400: %s', async (_nome, corpo) => {
    const antes = (await a.dono.get('/empresa/horario-comercial')).json();
    const res = await a.dono.put('/empresa/horario-comercial', corpo);
    expect(res.statusCode).toBe(400);
    expect((await a.dono.get('/empresa/horario-comercial')).json()).toEqual(antes);
  });

  it('isolamento: gravar na A não muda a B; empresa_id no corpo é ignorado', async () => {
    const antesB = (await b.dono.get('/empresa/horario-comercial')).json();
    const res = await a.dono.put('/empresa/horario-comercial', { ...comSabado('08:30', '12:30'), empresa_id: b.dados.empresaId });
    expect(res.statusCode).toBe(200);
    expect((await b.dono.get('/empresa/horario-comercial')).json()).toEqual(antesB);
    expect((await a.dono.get('/empresa/horario-comercial')).json()).toEqual(comSabado('08:30', '12:30'));
  });

  it('o banco recusa valor inválido mesmo fora da API (CHECK)', async () => {
    const ruim = async (v: unknown) =>
      owner.query('UPDATE empresas SET horario_comercial = $2::jsonb WHERE id = $1', [a.dados.empresaId, JSON.stringify(v)]);
    await expect(ruim({ dias: [] })).rejects.toThrow(/empresas_horario_comercial_valido/);
    await expect(ruim(HORARIO_COMERCIAL_PADRAO.slice(0, 6))).rejects.toThrow(/empresas_horario_comercial_valido/);
    await expect(
      ruim(HORARIO_COMERCIAL_PADRAO.map((d, i) => (i === 1 ? { abre: '17:00', fecha: '09:00' } : d))),
    ).rejects.toThrow(/empresas_horario_comercial_valido/);
    await expect(
      ruim(HORARIO_COMERCIAL_PADRAO.map((d, i) => (i === 1 ? { abre: '09:07', fecha: '17:00' } : d))),
    ).rejects.toThrow(/empresas_horario_comercial_valido/);
    await expect(ruim(HORARIO_COMERCIAL_PADRAO.map((d, i) => (i === 1 ? {} : d)))).rejects.toThrow(/empresas_horario_comercial_valido/);
    await expect(
      ruim(HORARIO_COMERCIAL_PADRAO.map((d, i) => (i === 1 ? { abre: '09:00' } : d))),
    ).rejects.toThrow(/empresas_horario_comercial_valido/);
    await expect(ruim(HORARIO_COMERCIAL_PADRAO.map((d, i) => (i === 1 ? 5 : d)))).rejects.toThrow(/empresas_horario_comercial_valido/);
  });

  it('o papel da aplicação só enxerga o horário da própria empresa (RLS)', async () => {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('SET LOCAL ROLE ailow_app');
      await c.query("SELECT set_config('app.empresa_id', $1, true)", [a.dados.empresaId]);
      const r = await c.query('SELECT id FROM empresas WHERE id = ANY($1::uuid[])', [[a.dados.empresaId, b.dados.empresaId]]);
      expect(r.rows.map((x) => x.id)).toEqual([a.dados.empresaId]);
      await c.query('ROLLBACK');
    } finally {
      c.release();
    }
  });
});
