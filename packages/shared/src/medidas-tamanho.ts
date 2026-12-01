import { z } from 'zod';
import { tamanhoSchema } from './produtos.js';

// PR05 / D-P3: tabela de medidas por tamanho (cm inteiros), uma por empresa. Só o Dono grava; Dono e Vendedor leem.
export const MEDIDAS_TAMANHO = ['embaixo_busto', 'busto', 'cintura', 'quadril'] as const;
export const medidaTamanhoSchema = z.enum(MEDIDAS_TAMANHO);
export type MedidaTamanho = z.infer<typeof medidaTamanhoSchema>;

export const MAX_ITENS_MEDIDAS = 200;
const cmSchema = z.number().int().min(0).max(300);

export const medidaItemSchema = z
  .strictObject({
    tamanho: tamanhoSchema,
    medida: medidaTamanhoSchema,
    min_cm: cmSchema,
    max_cm: cmSchema,
  })
  .refine((m) => m.min_cm <= m.max_cm, { error: 'o mínimo não pode passar do máximo', path: ['min_cm'] });
export type MedidaItem = z.infer<typeof medidaItemSchema>;

export const medidasTamanhoSchema = z
  .strictObject({ itens: z.array(medidaItemSchema).max(MAX_ITENS_MEDIDAS) })
  .refine(
    (t) => new Set(t.itens.map((i) => `${i.tamanho}|${i.medida}`)).size === t.itens.length,
    { error: 'tamanho e medida repetidos', path: ['itens'] },
  );
export type MedidasTamanho = z.infer<typeof medidasTamanhoSchema>;
