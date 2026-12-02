// Regras puras do horário comercial (S26, ADR 022). Sem Zod: o app web usa por `@ailow/shared/puro`.
// A S27 (badge de ponto) usa `horarioDoDia` para saber o expediente do dia.

export type DiaDoHorario = { fechado: true } | { abre: string; fecha: string };

/** Fuso do negócio (ADR 022): o "dia" e a hora do expediente são os de São Paulo, não os do UTC. */
export const FUSO_HORARIO_COMERCIAL = 'America/Sao_Paulo';

/** Padrão (D-G7): domingo fechado; segunda a sábado 09:00–17:00. Igual ao DEFAULT da coluna no banco. */
export const HORARIO_COMERCIAL_PADRAO: DiaDoHorario[] = [
  { fechado: true },
  ...Array.from({ length: 6 }, () => ({ abre: '09:00', fecha: '17:00' })),
];

export type ExpedienteDoDia =
  | { diaSemana: number; aberto: false }
  | { diaSemana: number; aberto: true; abre: string; fecha: string; abreMinutos: number; fechaMinutos: number };

const DIAS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const minutos = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * Expediente do dia de `data` (instante) no `fuso`: dia da semana (0 = domingo) e, se aberto, abre/fecha
 * em "HH:MM" e em minutos desde a meia-noite. `horario` são os 7 dias (índice = dia da semana).
 */
export function horarioDoDia(
  horario: readonly DiaDoHorario[],
  data: Date | string,
  fuso: string = FUSO_HORARIO_COMERCIAL,
): ExpedienteDoDia {
  const instante = typeof data === 'string' ? new Date(data) : data;
  if (Number.isNaN(instante.getTime())) throw new Error('data inválida');
  const nome = new Intl.DateTimeFormat('en-US', { timeZone: fuso, weekday: 'short' }).format(instante);
  const diaSemana = DIAS[nome];
  if (diaSemana === undefined) throw new Error(`dia da semana não reconhecido: ${nome}`);
  const dia = horario[diaSemana];
  if (!dia || 'fechado' in dia) return { diaSemana, aberto: false };
  return { diaSemana, aberto: true, abre: dia.abre, fecha: dia.fecha, abreMinutos: minutos(dia.abre), fechaMinutos: minutos(dia.fecha) };
}
