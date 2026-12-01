/**
 * Seed estrutural Marcant (só categorias + eixos + valores). Zero produtos/preços/estoque.
 *
 * Uso (pedido explícito do humano + EMPRESA_ID real):
 *   npx tsx apps/api/scripts/seed-estrutura-marcant.ts --empresa-id <UUID> --dry-run
 *   npx tsx apps/api/scripts/seed-estrutura-marcant.ts --empresa-id <UUID>
 *
 * Requer DATABASE_URL com papel que rode withEmpresa (ou superuser que seta app.empresa_id).
 */
import pg from 'pg';
import { CORES_PADRAO, TAMANHOS_PADRAO } from '@ailow/shared';

const CATEGORIAS: { nome: string; atributos: string[] }[] = [
  { nome: 'Calcinha', atributos: ['renda', 'compressão'] },
  { nome: 'Sutiã', atributos: ['bojo', 'aro', 'compressão', 'alça removível', 'renda'] },
  { nome: 'Modelador', atributos: ['compressão'] },
  { nome: 'Cinta', atributos: ['compressão'] },
  { nome: 'Body', atributos: [] },
  { nome: 'Robe', atributos: [] },
  { nome: 'Baby doll', atributos: [] },
  { nome: 'Conjunto', atributos: [] },
  { nome: 'Acessório', atributos: [] },
];

const TACAS = ['A', 'B', 'C', 'D'] as const;
// PR14a: nome legível + código curto (sufixo do QR).
const MODELAGENS = [
  { nome: 'Slim', codigo: 'SLI' },
  { nome: 'Plus', codigo: 'PLU' },
] as const;

// D-P3 / PR05: tabela de medidas da Marcant (cm). Tamanho = código usado no SKU; equivalência numérica entre parênteses.
// Cada linha: [tamanho, embaixo_busto, busto, cintura, quadril]; null = sem medida ("-").
type Faixa = readonly [number, number] | null;
const MEDIDAS_MARCANT: readonly (readonly [string, Faixa, Faixa, Faixa, Faixa])[] = [
  ['PP', [56, 61], [77, 82], null, null], // 38
  ['P', [62, 67], [83, 87], [54, 61], [76, 86]], // 40
  ['M', [68, 72], [88, 92], [62, 69], [87, 94]], // 42
  ['G', [73, 77], [93, 97], [70, 77], [95, 102]], // 44
  ['GG', [78, 82], [98, 102], [78, 85], [103, 110]], // 46
  ['XG', [83, 87], [103, 107], [86, 93], [111, 118]], // 48
  ['XGG', [88, 92], [108, 112], [94, 101], [119, 126]], // 50
  ['52', [93, 97], [113, 117], [102, 107], [127, 132]],
  ['54', [98, 102], [118, 122], [108, 113], [133, 138]],
];
const NOMES_MEDIDA = ['embaixo_busto', 'busto', 'cintura', 'quadril'] as const;

function linhasDeMedidas() {
  const linhas: { tamanho: string; medida: string; min: number; max: number }[] = [];
  for (const [tamanho, ...faixas] of MEDIDAS_MARCANT) {
    faixas.forEach((f, i) => {
      if (f) linhas.push({ tamanho, medida: NOMES_MEDIDA[i] as string, min: f[0], max: f[1] });
    });
  }
  return linhas;
}

function args(): { empresaId: string; dryRun: boolean } {
  const empresaId = process.argv.find((a) => a.startsWith('--empresa-id='))?.slice('--empresa-id='.length)
    ?? process.argv[process.argv.indexOf('--empresa-id') + 1];
  if (!empresaId || !/^[0-9a-f-]{36}$/i.test(empresaId)) {
    console.error('Informe --empresa-id <uuid>');
    process.exit(1);
  }
  return { empresaId, dryRun: process.argv.includes('--dry-run') };
}

async function withEmpresa<T>(pool: pg.Pool, empresaId: string, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query(`SELECT set_config('app.empresa_id', $1, true)`, [empresaId]);
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

async function main() {
  const { empresaId, dryRun } = args();
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL obrigatório');
    process.exit(1);
  }
  console.log(JSON.stringify({ empresaId, dryRun, categorias: CATEGORIAS.map((c) => c.nome), eixos: ['tamanho', 'cor', 'taca', 'modelagem'] }, null, 2));
  if (dryRun) {
    console.log('dry-run: nada gravado');
    return;
  }

  const pool = new pg.Pool({ connectionString: url });
  try {
    await withEmpresa(pool, empresaId, async (c) => {
      const agora = new Date();
      await c.query(
        `INSERT INTO eixos_grade (empresa_id, nome, slug, tipo_valor, sistema, criado_em)
         VALUES ($1,'Tamanho','tamanho','tamanho',true,$2), ($1,'Cor','cor','cor',true,$2), ($1,'Taça','taca','texto',false,$2),
                ($1,'Modelagem','modelagem','texto',false,$2)
         ON CONFLICT (empresa_id, slug) DO NOTHING`,
        [empresaId, agora],
      );
      const eixos = await c.query<{ id: string; slug: string }>(`SELECT id, slug FROM eixos_grade`);
      const idTam = eixos.rows.find((e) => e.slug === 'tamanho')!.id;
      const idCor = eixos.rows.find((e) => e.slug === 'cor')!.id;
      const idTaca = eixos.rows.find((e) => e.slug === 'taca')!.id;
      const idModelagem = eixos.rows.find((e) => e.slug === 'modelagem')!.id;

      await c.query(
        `INSERT INTO valores_eixo (empresa_id, eixo_id, nome, criado_em)
         SELECT $1, $2, nome, $4 FROM unnest($3::text[]) AS t(nome) ON CONFLICT DO NOTHING`,
        [empresaId, idTam, [...TAMANHOS_PADRAO], agora],
      );
      // Tamanhos da tabela de medidas que a lista padrão não traz (PP, XG, XGG); idempotente.
      await c.query(
        `INSERT INTO valores_eixo (empresa_id, eixo_id, nome, criado_em)
         SELECT $1, $2, nome, $4 FROM unnest($3::text[]) AS t(nome)
          WHERE NOT EXISTS (
            SELECT 1 FROM valores_eixo v WHERE v.eixo_id = $2 AND lower(btrim(v.nome)) = lower(t.nome)
          )`,
        [empresaId, idTam, MEDIDAS_MARCANT.map((m) => m[0]), agora],
      );
      // Medidas por tamanho: só preenche se a empresa ainda não tem tabela (não sobrescreve edição do Dono).
      const jaTem = await c.query(`SELECT 1 FROM medidas_tamanho LIMIT 1`);
      if (jaTem.rowCount === 0) {
        for (const l of linhasDeMedidas()) {
          await c.query(
            `INSERT INTO medidas_tamanho (empresa_id, tamanho, medida, min_cm, max_cm) VALUES ($1,$2,$3,$4,$5)
             ON CONFLICT DO NOTHING`,
            [empresaId, l.tamanho, l.medida, l.min, l.max],
          );
        }
      }
      await c.query(
        `INSERT INTO valores_eixo (empresa_id, eixo_id, nome, amostra, criado_em)
         SELECT $1, $2, nome, amostra, $5 FROM unnest($3::text[], $4::text[]) AS t(nome, amostra) ON CONFLICT DO NOTHING`,
        [empresaId, idCor, CORES_PADRAO.map((x) => x.nome), CORES_PADRAO.map((x) => x.amostra), agora],
      );
      await c.query(
        `INSERT INTO valores_eixo (empresa_id, eixo_id, nome, criado_em)
         SELECT $1, $2, nome, $4 FROM unnest($3::text[]) AS t(nome) ON CONFLICT DO NOTHING`,
        [empresaId, idTaca, [...TACAS], agora],
      );
      // ADR 020 (D-P1): Modelagem na biblioteca, NÃO ligada às categorias (o Dono liga onde fizer sentido).
      await c.query(
        `INSERT INTO valores_eixo (empresa_id, eixo_id, nome, codigo, criado_em)
         SELECT $1, $2, nome, codigo, $5 FROM unnest($3::text[], $4::text[]) AS t(nome, codigo) ON CONFLICT DO NOTHING`,
        [empresaId, idModelagem, MODELAGENS.map((m) => m.nome), MODELAGENS.map((m) => m.codigo), agora],
      );
      // Semente antiga (sem código): completa o código sem sobrescrever o que já existe.
      await c.query(
        `UPDATE valores_eixo v SET codigo = t.codigo
           FROM unnest($2::text[], $3::text[]) AS t(nome, codigo)
          WHERE v.eixo_id = $1 AND v.nome = t.nome AND v.codigo IS NULL`,
        [idModelagem, MODELAGENS.map((m) => m.nome), MODELAGENS.map((m) => m.codigo)],
      );

      for (const cat of CATEGORIAS) {
        const existente = await c.query(
          `SELECT id FROM categorias WHERE tipo = 'produto' AND lower(btrim(nome)) = lower(btrim($1))`,
          [cat.nome],
        );
        let catId: string;
        if (existente.rowCount === 1) {
          catId = existente.rows[0].id as string;
          await c.query(`UPDATE categorias SET atributos = $2, ativa = true WHERE id = $1`, [catId, cat.atributos]);
        } else {
          const r = await c.query(
            `INSERT INTO categorias (empresa_id, nome, atributos, tipo, criado_em)
             VALUES ($1, $2, $3, 'produto', $4) RETURNING id`,
            [empresaId, cat.nome, cat.atributos, agora],
          );
          catId = r.rows[0].id as string;
        }
        await c.query(`DELETE FROM categoria_eixos WHERE categoria_id = $1`, [catId]);
        await c.query(
          `INSERT INTO categoria_eixos (empresa_id, categoria_id, eixo_id, seq) VALUES
           ($1,$2,$3,0), ($1,$2,$4,1)`,
          [empresaId, catId, idTam, idCor],
        );
        // Taça na biblioteca, NÃO ligada (spec §5.2)
      }

      const produtos = await c.query(`SELECT count(*)::int AS n FROM produtos`);
      if (produtos.rows[0].n > 0) {
        console.warn(`aviso: empresa já tem ${produtos.rows[0].n} produtos; seed não cria nem apaga produtos`);
      }
    });
    console.log('seed estrutura Marcant concluído (0 produtos criados; Taça desligada das categorias)');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
