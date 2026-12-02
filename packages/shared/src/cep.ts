import { z } from 'zod';
import { normalizarCep } from './clientes-calculos.js';

// Contrato de GET /cep/{cep} (S08, G3, D-G13): consulta o ViaCEP pela nossa API; só o CEP sai do sistema.
// Sem .transform() nos schemas (o serializador do Zod 4 não codifica transformação de mão única): a rota normaliza.
export const cepParamsSchema = z.object({
  cep: z.string().max(20).refine((v) => normalizarCep(v) !== null, { error: 'CEP com 8 dígitos, ex.: 01310-100' }),
});

export const cepResponseSchema = z.object({
  cep: z.string().regex(/^\d{8}$/),
  logradouro: z.string().nullable(),
  bairro: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
});
export type CepEndereco = z.infer<typeof cepResponseSchema>;

export const MENSAGEM_CEP_INDISPONIVEL = 'Não deu para buscar o CEP agora; preencha o endereço à mão';
export const MENSAGEM_CEP_NAO_ENCONTRADO = 'CEP não encontrado; confira os números ou preencha o endereço à mão';
