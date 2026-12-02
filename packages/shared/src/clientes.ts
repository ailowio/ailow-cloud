import { z } from 'zod';
import { UFS, nascimentoValido, normalizarCelular, normalizarCep, normalizarCpf } from './clientes-calculos.js';
import { cursorSchema, paginaSchema } from './produtos.js';

// Contrato de Clientes (S09, RF-CLI-01…04; D8). ADR 007.
// Sem .transform() nos schemas de RESPOSTA (o serializador do Zod 4 não codifica transformação de mão única).
export * from './clientes-calculos.js';

export const NOME_CLIENTE_MAX = 80;
export const LIMITE_CLIENTES_NA_LISTA = 200;

const nomeSchema = z.string().trim().min(1, { error: 'informe o nome' }).max(NOME_CLIENTE_MAX);

// Aceita o celular como a pessoa digita (máscara, +55) e entrega só os 11 dígitos.
export const celularSchema = z
  .string()
  .max(40)
  .refine((v) => normalizarCelular(v) !== null, { error: 'celular com DDD e 9 dígitos, ex.: (11) 91234-5678' })
  .transform((v) => normalizarCelular(v) as string);

// ---- Dados extras (S07, G2, ADR 021): todos opcionais. Texto vazio vira `null` (= sem dado); `null` na edição apaga
// o campo e campo ausente na edição o mantém.
const TAMANHOS_ENDERECO = { logradouro: 100, numero: 20, complemento: 60, bairro: 60, cidade: 60 } as const;

const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

// Valida e normaliza uma entrada digitada (CPF, CEP, UF): o contrato entrega só o valor canônico.
const normalizadoOpcional = (max: number, normalizar: (v: string) => string | null, mensagem: string) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v === null || normalizar(v) !== null, { error: mensagem })
    .transform((v) => (v === null ? null : (normalizar(v) as string)))
    .nullable()
    .optional();

// "Hoje" no fuso da loja: o banco guarda só a data, e "não futura" (CHECK volátil não existe) vive aqui.
const hojeNaLoja = (): string => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

const dadosExtrasShape = {
  cpf: normalizadoOpcional(20, normalizarCpf, 'CPF inválido, confira os números'),
  nascimento: z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v === null || nascimentoValido(v, hojeNaLoja()), {
      error: 'data de aniversário inválida (AAAA-MM-DD, de 1900 até hoje)',
    })
    .nullable()
    .optional(),
  cep: normalizadoOpcional(12, normalizarCep, 'CEP com 8 dígitos, ex.: 01310-100'),
  logradouro: textoOpcional(TAMANHOS_ENDERECO.logradouro),
  numero: textoOpcional(TAMANHOS_ENDERECO.numero),
  complemento: textoOpcional(TAMANHOS_ENDERECO.complemento),
  bairro: textoOpcional(TAMANHOS_ENDERECO.bairro),
  cidade: textoOpcional(TAMANHOS_ENDERECO.cidade),
  uf: normalizadoOpcional(
    2,
    (v) => {
      const maiuscula = v.toUpperCase();
      return (UFS as readonly string[]).includes(maiuscula) ? maiuscula : null;
    },
    'UF inválida, ex.: SP',
  ),
};

// ------------------------------------------------------------------ entrada
// A empresa e o autor vêm da sessão, nunca do corpo: campo desconhecido é recusado.
export const clienteNovoSchema = z.strictObject({
  nome: nomeSchema,
  celular: celularSchema,
  // RF-CLI-04: "já informei ao cliente para que usamos o celular dele"; a API grava a data.
  aviso_lgpd: z.boolean().default(false),
  ...dadosExtrasShape,
});
export type ClienteNovo = z.infer<typeof clienteNovoSchema>;

// RF-CLI-05: nome e celular se corrigem (obrigatórios); CPF, aniversário e endereço são opcionais (ausente = mantém,
// `null` = apaga). O aviso LGPD tem rota própria (a data do 1º aviso é evidência).
export const clienteEditarSchema = z.strictObject({ nome: nomeSchema, celular: celularSchema, ...dadosExtrasShape });
export type ClienteEditar = z.infer<typeof clienteEditarSchema>;

// A lista mostra os clientes ativos; os inativados (RF-CLI-04) ficam numa aba à parte, só para o Dono.
export const SITUACOES_CLIENTE = ['ativos', 'inativos'] as const;
export const clientesQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  situacao: z.enum(SITUACOES_CLIENTE).default('ativos'),
  depois: cursorSchema.optional(), // ADR 016
});
export const clienteIdParamsSchema = z.object({ id: z.uuid() });

// ------------------------------------------------------------------ saída
// `ativo: false` = inativado pelo Dono (RF-CLI-04): some da busca padrão e pode ser reativado.
export const clienteSchema = z.object({
  id: z.uuid(),
  nome: z.string(),
  celular: z.string(),
  aviso_lgpd_em: z.string().nullable(),
  ativo: z.boolean(),
  criado_em: z.string(),
});
export type Cliente = z.infer<typeof clienteSchema>;

// Ficha completa (S07, ADR 021): os dados básicos acima + CPF, aniversário e endereço (`null` = não informado).
// O contrato básico não muda (o teste existente fixa as suas chaves); a API responde com a ficha.
export const clienteFichaSchema = clienteSchema.extend({
  cpf: z.string().nullable().describe('CPF completo, só dígitos (11)'),
  nascimento: z.string().nullable().describe('AAAA-MM-DD'),
  cep: z.string().nullable(),
  logradouro: z.string().nullable(),
  numero: z.string().nullable(),
  complemento: z.string().nullable(),
  bairro: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
});
export type ClienteFicha = z.infer<typeof clienteFichaSchema>;

// Mesma forma da ficha, mas o `cpf` vem mascarado (`***.456.789-**`): a lista nunca trafega o CPF inteiro (D-G2, ADR 021).
export const clienteDaListaSchema = clienteFichaSchema.extend({
  cpf: z.string().nullable().describe('CPF mascarado, ex.: ***.456.789-**'),
});
export const clientesResponseSchema = z.object({
  clientes: z.array(clienteDaListaSchema),
  truncado: z.boolean(),
  ...paginaSchema,
});
export const clienteCriadoSchema = z.object({ id: z.uuid() });
