// Aviso de ponto (S27, F2/F3, D-G8). Sem Zod: o app web usa por `@ailow/shared/puro`.
import { FUSO_HORARIO_COMERCIAL, horarioDoDia, type DiaDoHorario } from './horario-comercial-calculos.js';

export type AvisoDePonto = 'nenhum' | 'bater_entrada' | 'marcar_saida';

/** D-G8 (b): o lembrete de saída começa tantos minutos antes do FIM do expediente daquele dia. */
export const MINUTOS_ANTES_DO_FIM = 15;

/** Só o que a regra precisa de um ponto. Contam os pontos ATIVOS (a API já omite os excluídos); os ajustados pelo Dono valem. */
export interface PontoDoAviso {
  tipo: 'entrada' | 'saida';
  registrado_em: string; // instante ISO
}

export interface EntradaDoAviso {
  horario: readonly DiaDoHorario[];
  /** Pontos do usuário; os que não forem do dia de `agora` (no `fuso`) são ignorados. */
  pontosDeHoje: readonly PontoDoAviso[];
  agora: Date;
  fuso?: string;
  /**
   * A última batida do usuário é uma entrada de um dia anterior ainda aberta: a próxima batida seria uma SAÍDA,
   * então "bata a entrada" seria enganoso. Nesse caso não há aviso (o Dono ajusta o ponto esquecido).
   */
  emAbertoDeOutroDia?: boolean;
}

function dataCivil(instante: Date, fuso: string): string {
  // 'en-CA' => AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instante);
}

function minutosDoDia(instante: Date, fuso: string): number {
  const partes = new Intl.DateTimeFormat('en-GB', { timeZone: fuso, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(instante);
  const valor = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value);
  return valor('hour') * 60 + valor('minute');
}

/**
 * Quando avisar o usuário para bater o ponto.
 * - `bater_entrada`: dentro do expediente do dia (abre <= agora < fecha), sem NENHUM ponto hoje.
 * - `marcar_saida`: dentro do expediente e a partir de 15 min antes do fim DAQUELE dia, com a última batida de hoje
 *   sendo uma entrada (sem saída depois dela). Saiu e voltou ⇒ a nova entrada em aberto conta.
 * - `nenhum`: fora do expediente (antes de abrir, a partir do fechamento), dia fechado, ou já saiu.
 * "Hoje" e as horas são as do `fuso` (padrão São Paulo), nunca as do UTC.
 */
export function avisoDePonto(entrada: EntradaDoAviso): AvisoDePonto {
  const fuso = entrada.fuso ?? FUSO_HORARIO_COMERCIAL;
  const expediente = horarioDoDia(entrada.horario, entrada.agora, fuso);
  if (!expediente.aberto) return 'nenhum';
  const agora = minutosDoDia(entrada.agora, fuso);
  if (agora < expediente.abreMinutos || agora >= expediente.fechaMinutos) return 'nenhum';
  if (entrada.emAbertoDeOutroDia) return 'nenhum';

  const hoje = dataCivil(entrada.agora, fuso);
  const doDia = entrada.pontosDeHoje
    .filter((p) => dataCivil(new Date(p.registrado_em), fuso) === hoje)
    .sort((a, b) => Date.parse(a.registrado_em) - Date.parse(b.registrado_em));
  const ultimo = doDia[doDia.length - 1];
  if (!ultimo) return 'bater_entrada';
  if (ultimo.tipo === 'saida') return 'nenhum';
  return agora >= expediente.fechaMinutos - MINUTOS_ANTES_DO_FIM ? 'marcar_saida' : 'nenhum';
}
