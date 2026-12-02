import { randomBytes } from 'node:crypto';
import { runner } from 'node-pg-migrate';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';

// S26 / OPS-11: a migração 20261202130000 desce (uma etapa) e sobe de novo; empresas existentes ganham o padrão.
describe('migração horario-comercial', () => {
  const base = new URL(process.env.DATABASE_URL_TEST as string);
  const nome = `mighor_${randomBytes(4).toString('hex')}`;
  const url = new URL(base);
  url.pathname = `/${nome}`;
  const admin = new pg.Client({ connectionString: base.toString() });

  const rodar = (direction: 'up' | 'down', count?: number) =>
    runner({
      databaseUrl: url.toString(),
      dir: 'migrations',
      migrationsTable: 'pgmigrations',
      direction,
      count: count ?? Number.POSITIVE_INFINITY,
      log: () => {},
    });

  const consulta = async <T>(sql: string, params: unknown[] = []) => {
    const c = new pg.Client({ connectionString: url.toString() });
    await c.connect();
    try {
      return (await c.query(sql, params)).rows as T[];
    } finally {
      await c.end();
    }
  };

  const estado = async () => {
    const r = await consulta<{ tem_coluna: boolean; tem_check: boolean }>(
      `SELECT
         EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'empresas' AND column_name = 'horario_comercial') AS tem_coluna,
         EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'empresas_horario_comercial_valido') AS tem_check`,
    );
    return r[0];
  };

  afterAll(async () => {
    await admin.query(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);
    await admin.end();
  });

  it('sobe com a coluna; desce 1 etapa e volta; empresa existente ganha o padrão seg–sáb 09–17', async () => {
    await admin.connect();
    await admin.query(`CREATE DATABASE ${nome}`);

    // Estado anterior: sobe tudo, desce a nossa, cria uma empresa "antiga" e sobe de novo.
    await rodar('up');
    expect(await estado()).toEqual({ tem_coluna: true, tem_check: true });

    // 2 etapas: clientes-dados-extras (S07) é posterior e desce primeiro; depois desce esta (D-G18).
    await rodar('down', 2);
    expect(await estado()).toEqual({ tem_coluna: false, tem_check: false });

    await consulta(`INSERT INTO empresas (nome) VALUES ('Antiga')`);
    await rodar('up');
    expect(await estado()).toEqual({ tem_coluna: true, tem_check: true });

    const r = await consulta<{ horario_comercial: unknown[] }>(`SELECT horario_comercial FROM empresas WHERE nome = 'Antiga'`);
    expect(r[0]?.horario_comercial).toEqual([
      { fechado: true },
      ...Array.from({ length: 6 }, () => ({ abre: '09:00', fecha: '17:00' })),
    ]);
  });
});
