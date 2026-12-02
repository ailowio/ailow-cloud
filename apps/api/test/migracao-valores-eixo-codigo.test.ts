import { randomBytes } from 'node:crypto';
import { runner } from 'node-pg-migrate';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';

// PR14a / OPS-11: a migração 20261201140000 desce (uma etapa) e sobe de novo; o efeito é conferido no catálogo.
describe('migração valores-eixo-codigo', () => {
  const base = new URL(process.env.DATABASE_URL_TEST as string);
  const nome = `migcod_${randomBytes(4).toString('hex')}`;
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

  const estado = async () => {
    const c = new pg.Client({ connectionString: url.toString() });
    await c.connect();
    try {
      const r = await c.query(
        `SELECT
           EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'valores_eixo' AND column_name = 'codigo') AS tem_codigo,
           EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'valores_eixo_codigo_idx') AS tem_indice`,
      );
      return r.rows[0] as { tem_codigo: boolean; tem_indice: boolean };
    } finally {
      await c.end();
    }
  };

  afterAll(async () => {
    await admin.query(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);
    await admin.end();
  });

  it('sobe com código no valor de eixo; desce 1 etapa e volta; sobe de novo', async () => {
    await admin.connect();
    await admin.query(`CREATE DATABASE ${nome}`);

    await rodar('up');
    expect(await estado()).toEqual({ tem_codigo: true, tem_indice: true });

    // 3 etapas: clientes-dados-extras (S07) e horario-comercial (S26) são posteriores e descem primeiro; depois desce
    // esta (D-G18).
    await rodar('down', 3);
    expect(await estado()).toEqual({ tem_codigo: false, tem_indice: false });

    await rodar('up');
    expect(await estado()).toEqual({ tem_codigo: true, tem_indice: true });
  });
});
