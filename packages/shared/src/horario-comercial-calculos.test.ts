import { describe, expect, it } from 'vitest';
import { HORARIO_COMERCIAL_PADRAO, horarioDoDia } from './horario-comercial-calculos.js';

// S26 / D-G7: horário comercial por dia da semana (0 = domingo ... 6 = sábado), em America/Sao_Paulo.
describe('horarioDoDia', () => {
  it('padrão: domingo fechado', () => {
    // 2026-12-06 é domingo
    expect(horarioDoDia(HORARIO_COMERCIAL_PADRAO, '2026-12-06T15:00:00Z')).toEqual({ diaSemana: 0, aberto: false });
  });

  it('padrão: segunda a sábado abrem 09:00 e fecham 17:00', () => {
    // 2026-12-07 segunda ... 2026-12-12 sábado
    for (let d = 7; d <= 12; d++) {
      const r = horarioDoDia(HORARIO_COMERCIAL_PADRAO, `2026-12-${String(d).padStart(2, '0')}T15:00:00Z`);
      expect(r).toEqual({
        diaSemana: d - 6,
        aberto: true,
        abre: '09:00',
        fecha: '17:00',
        abreMinutos: 540,
        fechaMinutos: 1020,
      });
    }
  });

  it('usa o dia de São Paulo, não o do UTC: 01:00Z de segunda ainda é domingo à noite em SP', () => {
    // 2026-12-07T01:00:00Z = 2026-12-06 22:00 em SP (domingo)
    expect(horarioDoDia(HORARIO_COMERCIAL_PADRAO, '2026-12-07T01:00:00Z').diaSemana).toBe(0);
    // 2026-12-07T02:59:59Z = 2026-12-06 23:59:59 em SP (ainda domingo); 03:00:00Z já é segunda em SP
    expect(horarioDoDia(HORARIO_COMERCIAL_PADRAO, '2026-12-07T02:59:59Z').diaSemana).toBe(0);
    expect(horarioDoDia(HORARIO_COMERCIAL_PADRAO, '2026-12-07T03:00:00Z').diaSemana).toBe(1);
  });

  it('o horário configurado de cada dia é o devolvido (sábado 09:00–13:00)', () => {
    const dias = HORARIO_COMERCIAL_PADRAO.map((d, i) => (i === 6 ? { abre: '09:00', fecha: '13:00' } : d));
    // 2026-12-12 é sábado
    expect(horarioDoDia(dias, new Date('2026-12-12T15:00:00Z'))).toMatchObject({ diaSemana: 6, aberto: true, fecha: '13:00', fechaMinutos: 780 });
  });

  it('aceita outro fuso explícito', () => {
    // 2026-12-07T01:00:00Z = segunda 10:00 em Tóquio
    expect(horarioDoDia(HORARIO_COMERCIAL_PADRAO, '2026-12-07T01:00:00Z', 'Asia/Tokyo').diaSemana).toBe(1);
  });

  it('data inválida lança erro', () => {
    expect(() => horarioDoDia(HORARIO_COMERCIAL_PADRAO, 'ontem')).toThrow();
  });
});
