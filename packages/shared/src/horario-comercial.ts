import { z } from 'zod';

// Contrato do horário comercial da empresa (S26, F1, D-G7, ADR 022).
// 7 dias, índice 0 = domingo ... 6 = sábado (igual a `Date#getDay`). Cada dia é `{ fechado: true }` ou `{ abre, fecha }`.

/** Horário só em passos de 15 minutos: HH:MM com MM em 00, 15, 30 ou 45 (00:00 a 23:45). */
export const HORARIO_HHMM = /^([01]\d|2[0-3]):(00|15|30|45)$/;
const hhmmSchema = z.string().regex(HORARIO_HHMM, { error: 'horário em HH:MM, de 15 em 15 minutos' });

const diaFechadoSchema = z.strictObject({ fechado: z.literal(true) });
const diaAbertoSchema = z
  .strictObject({ abre: hhmmSchema, fecha: hhmmSchema })
  // Strings HH:MM com zero à esquerda ordenam como o relógio.
  .refine((d) => d.abre < d.fecha, { error: 'abre tem de ser antes de fecha', path: ['fecha'] });

export const diaHorarioSchema = z.union([diaFechadoSchema, diaAbertoSchema]);
export type DiaHorario = z.infer<typeof diaHorarioSchema>;

export const horarioComercialSchema = z.object({
  // Exatamente 7 dias; o índice é o dia da semana (0 = domingo).
  dias: z.array(diaHorarioSchema).length(7, { error: 'informe os 7 dias da semana' }),
});
export type HorarioComercial = z.infer<typeof horarioComercialSchema>;
