import { describe, expect, it } from 'vitest';
import { horarioComercialSchema } from './horario-comercial.js';
import { HORARIO_COMERCIAL_PADRAO } from './horario-comercial-calculos.js';

// S26 / D-G7: contrato do horário comercial.
describe('horarioComercialSchema', () => {
  const ok = { dias: HORARIO_COMERCIAL_PADRAO };

  it('aceita o padrão (domingo fechado, segunda a sábado 09:00–17:00)', () => {
    expect(horarioComercialSchema.safeParse(ok).success).toBe(true);
  });

  it('exige exatamente 7 dias', () => {
    expect(horarioComercialSchema.safeParse({ dias: HORARIO_COMERCIAL_PADRAO.slice(0, 6) }).success).toBe(false);
    expect(horarioComercialSchema.safeParse({ dias: [...HORARIO_COMERCIAL_PADRAO, { fechado: true }] }).success).toBe(false);
  });

  it('abre tem de ser antes de fecha', () => {
    const com = (d: unknown) => ({ dias: HORARIO_COMERCIAL_PADRAO.map((x, i) => (i === 1 ? d : x)) });
    expect(horarioComercialSchema.safeParse(com({ abre: '17:00', fecha: '09:00' })).success).toBe(false);
    expect(horarioComercialSchema.safeParse(com({ abre: '09:00', fecha: '09:00' })).success).toBe(false);
    expect(horarioComercialSchema.safeParse(com({ abre: '09:00', fecha: '09:15' })).success).toBe(true);
  });

  it('minutos só em passo de 15 e formato HH:MM', () => {
    const com = (d: unknown) => ({ dias: HORARIO_COMERCIAL_PADRAO.map((x, i) => (i === 1 ? d : x)) });
    expect(horarioComercialSchema.safeParse(com({ abre: '09:10', fecha: '17:00' })).success).toBe(false);
    expect(horarioComercialSchema.safeParse(com({ abre: '9:00', fecha: '17:00' })).success).toBe(false);
    expect(horarioComercialSchema.safeParse(com({ abre: '09:00', fecha: '24:00' })).success).toBe(false);
    expect(horarioComercialSchema.safeParse(com({ abre: '09:45', fecha: '23:45' })).success).toBe(true);
  });
});
