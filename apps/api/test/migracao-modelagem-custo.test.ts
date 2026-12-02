import { randomBytes } from 'node:crypto';
import { runner } from 'node-pg-migrate';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';

// PR04 / OPS-11: a migração 20261201120000 desce (uma etapa) e sobe de novo, e o efeito é conferido no catálogo.
describe('migração produtos-modelagem-custo-sku', () => {
  const base = new URL(process.env.DATABASE_URL_TEST as string);
  const nome = `migmod_${randomBytes(4).toString('hex')}`;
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
           (SELECT is_nullable FROM information_schema.columns WHERE table_name = 'produtos' AND column_name = 'porte') AS porte_nulo,
           EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'skus' AND column_name = 'custo_centavos') AS tem_custo_sku,
           coalesce((SELECT has_column_privilege('ailow_app', 'skus', a.attnum, 'UPDATE')
                       FROM pg_attribute a
                      WHERE a.attrelid = 'skus'::regclass AND a.attname = 'custo_centavos' AND NOT a.attisdropped), false) AS pode_atualizar`,
      );
      return r.rows[0] as { porte_nulo: string; tem_custo_sku: boolean; pode_atualizar: boolean };
    } finally {
      await c.end();
    }
  };

  afterAll(async () => {
    await admin.query(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);
    await admin.end();
  });

  it('sobe com porte opcional e custo no SKU; desce 1 etapa e volta ao estado anterior; sobe de novo', async () => {
    await admin.connect();
    await admin.query(`CREATE DATABASE ${nome}`);

    await rodar('up');
    expect(await estado()).toEqual({ porte_nulo: 'YES', tem_custo_sku: true, pode_atualizar: true });

    // 5 etapas: clientes-dados-extras (S07), horario-comercial (S26), valores-eixo-codigo (PR14a) e medidas-tamanho
    // (PR05) são posteriores e descem primeiro; depois desce esta (D-G18).
    await rodar('down', 5);
    expect(await estado()).toEqual({ porte_nulo: 'NO', tem_custo_sku: false, pode_atualizar: false });

    await rodar('up');
    expect(await estado()).toEqual({ porte_nulo: 'YES', tem_custo_sku: true, pode_atualizar: true });
  });
});
