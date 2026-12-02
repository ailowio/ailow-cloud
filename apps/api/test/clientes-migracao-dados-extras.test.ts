import { randomBytes } from 'node:crypto';
import { runner } from 'node-pg-migrate';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';

// S07 / ADR 021 / OPS-11: a migração 20261202150000 desce (uma etapa) e sobe de novo; o efeito é conferido no catálogo,
// e as travas do banco (CHECKs, GRANT de coluna) são exercitadas com o papel de runtime.
const COLUNAS = ['cpf', 'nascimento', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'];

describe('migração clientes-dados-extras', () => {
  const base = new URL(process.env.DATABASE_URL_TEST as string);
  const nome = `migcli_${randomBytes(4).toString('hex')}`;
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

  const conectar = async () => {
    const c = new pg.Client({ connectionString: url.toString() });
    await c.connect();
    return c;
  };

  const colunasPresentes = async () => {
    const c = await conectar();
    try {
      const r = await c.query(
        `SELECT column_name FROM information_schema.columns WHERE table_name = 'clientes' AND column_name = ANY($1::text[]) ORDER BY column_name`,
        [COLUNAS],
      );
      return r.rows.map((x) => x.column_name as string);
    } finally {
      await c.end();
    }
  };

  afterAll(async () => {
    await admin.query(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);
    await admin.end();
  });

  it('sobe com as 9 colunas; desce 1 etapa e elas somem; sobe de novo', async () => {
    await admin.connect();
    await admin.query(`CREATE DATABASE ${nome}`);

    await rodar('up');
    expect(await colunasPresentes()).toEqual([...COLUNAS].sort());

    await rodar('down', 1);
    expect(await colunasPresentes()).toEqual([]);

    await rodar('up');
    expect(await colunasPresentes()).toEqual([...COLUNAS].sort());
  });

  it('o banco recusa CPF, CEP, UF e textos fora do formato e o papel de runtime só atualiza as colunas concedidas', async () => {
    const c = await conectar();
    try {
      const emp = (await c.query(`INSERT INTO empresas (nome) VALUES ('Mig Cli') RETURNING id`)).rows[0].id as string;
      const usr = (
        await c.query(
          `INSERT INTO usuarios (empresa_id, nome, perfil, email, senha_hash, pin_hash) VALUES ($1, 'D', 'dono', $2, 'x', 'x') RETURNING id`,
          [emp, `d-${randomBytes(4).toString('hex')}@teste.com`],
        )
      ).rows[0].id as string;
      const inserir = (extra: Record<string, unknown>, celular: string) => {
        const chaves = Object.keys(extra);
        const colunas = ['empresa_id', 'nome', 'celular', 'criado_por', ...chaves];
        const valores = [emp, 'Ana', celular, usr, ...Object.values(extra)];
        return c.query(
          `INSERT INTO clientes (${colunas.join(', ')}) VALUES (${valores.map((_, i) => `$${i + 1}`).join(', ')})`,
          valores,
        );
      };
      await inserir({}, '11911110001'); // só o mínimo continua válido
      await inserir({ cpf: '52998224725', nascimento: '1990-05-17', cep: '01310100', uf: 'SP', logradouro: 'Rua A' }, '11911110002');
      await expect(inserir({ cpf: '5299822472' }, '11911110003')).rejects.toThrow(/check/i);
      await expect(inserir({ cpf: '5299822472a' }, '11911110004')).rejects.toThrow(/check/i);
      await expect(inserir({ cep: '0131010' }, '11911110005')).rejects.toThrow(/check/i);
      await expect(inserir({ uf: 'sp' }, '11911110006')).rejects.toThrow(/check/i);
      await expect(inserir({ uf: 'SPP' }, '11911110007')).rejects.toThrow(/check/i);
      await expect(inserir({ logradouro: 'x'.repeat(101) }, '11911110008')).rejects.toThrow(/check/i);
      await expect(inserir({ cidade: '   ' }, '11911110009')).rejects.toThrow(/check/i);

      // papel de runtime: atualiza as colunas novas (GRANT de coluna), com a RLS ligada
      await c.query('BEGIN');
      await c.query('SET LOCAL ROLE ailow_app');
      await c.query(`SELECT set_config('app.empresa_id', $1, true)`, [emp]);
      const up = await c.query(`UPDATE clientes SET cpf = '11144477735', uf = 'RJ' WHERE celular = '11911110001'`);
      expect(up.rowCount).toBe(1);
      await expect(c.query(`UPDATE clientes SET criado_em = now() WHERE celular = '11911110001'`)).rejects.toThrow(/permission denied/i);
      await c.query('ROLLBACK');
    } finally {
      await c.end();
    }
  });
});
