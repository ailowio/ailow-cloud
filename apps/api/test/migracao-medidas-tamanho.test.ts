import { randomBytes } from 'node:crypto';
import { runner } from 'node-pg-migrate';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';

// PR05 / OPS-11: a migração 20261201130000 (medidas_tamanho) desce uma etapa e sobe de novo; o efeito é conferido no catálogo.
describe('migração medidas-tamanho', () => {
  const base = new URL(process.env.DATABASE_URL_TEST as string);
  const nome = `migmed_${randomBytes(4).toString('hex')}`;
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

  const existe = async () => {
    const c = new pg.Client({ connectionString: url.toString() });
    await c.connect();
    try {
      const r = await c.query(`SELECT to_regclass('public.medidas_tamanho') IS NOT NULL AS existe`);
      return r.rows[0].existe as boolean;
    } finally {
      await c.end();
    }
  };

  afterAll(async () => {
    await admin.query(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);
    await admin.end();
  });

  it('sobe criando a tabela; desce 1 etapa e ela some; sobe de novo', async () => {
    await admin.connect();
    await admin.query(`CREATE DATABASE ${nome}`);

    await rodar('up');
    expect(await existe()).toBe(true);

    // 4 etapas: clientes-dados-extras (S07), horario-comercial (S26) e valores-eixo-codigo (PR14a) são posteriores e
    // descem primeiro; depois desce esta (D-G18).
    await rodar('down', 4);
    expect(await existe()).toBe(false);

    await rodar('up');
    expect(await existe()).toBe(true);
  });
});
