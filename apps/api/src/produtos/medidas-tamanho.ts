import { erroSchema, medidasTamanhoSchema, type MedidasTamanho } from '@ailow/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type pg from 'pg';
import { type Deps, registrarEvento } from '../acesso/comum.js';
import { type Guardas, sessaoDe } from '../acesso/guardas.js';
import { withEmpresa } from '../db.js';

const sessaoCookie = [{ sessao: [] }];

async function lerMedidas(c: pg.PoolClient): Promise<MedidasTamanho> {
  const r = await c.query(
    `SELECT tamanho, medida, min_cm, max_cm FROM medidas_tamanho ORDER BY seq`,
  );
  return {
    itens: r.rows.map((x) => ({
      tamanho: x.tamanho as string,
      medida: x.medida as MedidasTamanho['itens'][number]['medida'],
      min_cm: x.min_cm as number,
      max_cm: x.max_cm as number,
    })),
  };
}

// PR05 / D-P3: tabela de medidas da empresa. Dono e Vendedor leem; só o Dono grava (substitui a tabela inteira).
export async function registrarRotasMedidasTamanho(app: FastifyInstance, deps: Deps, g: Guardas): Promise<void> {
  const { pool, agora } = deps;
  const rotas = app.withTypeProvider<ZodTypeProvider>();
  const erros = { 401: erroSchema, 403: erroSchema };

  rotas.get(
    '/produtos/medidas-tamanho',
    {
      preValidation: [g.exigirSessao],
      schema: {
        tags: ['produtos'],
        summary: 'Tabela de medidas por tamanho, em cm (Dono e Vendedor)',
        security: sessaoCookie,
        response: { 200: medidasTamanhoSchema, ...erros },
      },
    },
    async (request) => {
      const s = sessaoDe(request);
      return withEmpresa(pool, s.empresaId, lerMedidas);
    },
  );

  rotas.put(
    '/produtos/medidas-tamanho',
    {
      preValidation: [g.exigirSessao, g.exigirPerfil('dono')],
      schema: {
        tags: ['produtos'],
        summary: 'Substitui a tabela de medidas inteira (Dono); mínimo ≤ máximo, 0 a 300 cm inteiros',
        security: sessaoCookie,
        body: medidasTamanhoSchema,
        response: { 200: medidasTamanhoSchema, 400: erroSchema, ...erros },
      },
    },
    async (request) => {
      const s = sessaoDe(request);
      return withEmpresa(pool, s.empresaId, async (c) => {
        await c.query('DELETE FROM medidas_tamanho');
        for (const i of request.body.itens) {
          await c.query(
            `INSERT INTO medidas_tamanho (empresa_id, tamanho, medida, min_cm, max_cm) VALUES ($1, $2, $3, $4, $5)`,
            [s.empresaId, i.tamanho, i.medida, i.min_cm, i.max_cm],
          );
        }
        await registrarEvento(c, {
          empresaId: s.empresaId,
          atorTipo: 'usuario',
          atorId: s.usuarioId,
          tipo: 'medidas_tamanho_definidas',
          em: agora(),
        });
        return lerMedidas(c);
      });
    },
  );
}
