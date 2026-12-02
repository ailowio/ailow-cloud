import {
  MENSAGEM_CEP_INDISPONIVEL,
  MENSAGEM_CEP_NAO_ENCONTRADO,
  cepParamsSchema,
  cepResponseSchema,
  erroSchema,
  normalizarCep,
} from '@ailow/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Guardas } from '../acesso/guardas.js';
import { type OpcoesViaCep, consultarViaCep } from './viacep.js';

// GET /cep/{cep} (S08, G3, D-G13): Dono e Vendedor (qualquer sessão). O navegador só fala com a própria origem; a API
// consulta o ViaCEP. O CEP é dado de endereço público, mas nem ele vai para o log: só status e duração.
export async function registrarRotasCep(app: FastifyInstance, opcoes: OpcoesViaCep, g: Guardas): Promise<void> {
  const rotas = app.withTypeProvider<ZodTypeProvider>();

  rotas.get(
    '/cep/:cep',
    {
      preValidation: [g.exigirSessao],
      schema: {
        tags: ['cep'],
        summary: 'Busca o endereço de um CEP no ViaCEP (aceita com ou sem hífen); só o CEP sai do sistema',
        security: [{ sessao: [] }],
        params: cepParamsSchema,
        response: { 200: cepResponseSchema, 400: erroSchema, 401: erroSchema, 404: erroSchema, 503: erroSchema },
      },
    },
    async (request, reply) => {
      const cep = normalizarCep(request.params.cep) as string;
      const inicio = performance.now();
      const r = await consultarViaCep(cep, opcoes);
      const duracaoMs = Math.round(performance.now() - inicio);
      request.log.info({ viacep: r.tipo === 'indisponivel' ? r.motivo : r.tipo, duracao_ms: duracaoMs }, 'consulta de CEP');
      if (r.tipo === 'nao_encontrado') {
        return reply.code(404).send({ erro: 'cep_nao_encontrado', mensagem: MENSAGEM_CEP_NAO_ENCONTRADO });
      }
      if (r.tipo === 'indisponivel') {
        return reply.code(503).send({ erro: 'cep_indisponivel', mensagem: MENSAGEM_CEP_INDISPONIVEL });
      }
      return r.endereco;
    },
  );
}
