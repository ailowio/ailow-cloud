import { describe, expect, it } from 'vitest';
import { avisoDePonto } from './aviso-ponto.js';
import { HORARIO_COMERCIAL_PADRAO, type DiaDoHorario } from './horario-comercial-calculos.js';

// S27 / F2, F3 / D-G8: aviso de ponto. Todas as datas são fixas (nada depende da hora real do teste, L-0014).
// São Paulo = UTC-3 o ano todo. 2026-12-07 é segunda-feira; 2026-12-06, domingo.
const FUSO = 'America/Sao_Paulo';
const entrada = (iso: string) => ({ tipo: 'entrada' as const, registrado_em: iso });
const saida = (iso: string) => ({ tipo: 'saida' as const, registrado_em: iso });
const aviso = (agora: string, pontosDeHoje: { tipo: 'entrada' | 'saida'; registrado_em: string }[] = [], horario: DiaDoHorario[] = HORARIO_COMERCIAL_PADRAO) =>
  avisoDePonto({ horario, pontosDeHoje, agora: new Date(agora), fuso: FUSO });

describe('avisoDePonto: entrada (D-G8 a)', () => {
  it('dentro do expediente e sem ponto hoje => bater_entrada', () => {
    expect(aviso('2026-12-07T12:00:00Z')).toBe('bater_entrada'); // 09:00 em SP, exatamente a abertura
    expect(aviso('2026-12-07T15:30:00Z')).toBe('bater_entrada'); // 12:30
    expect(aviso('2026-12-07T19:59:00Z')).toBe('bater_entrada'); // 16:59
  });

  it('antes de abrir => nenhum', () => {
    expect(aviso('2026-12-07T11:59:00Z')).toBe('nenhum'); // 08:59
  });

  it('a partir do fechamento => nenhum', () => {
    expect(aviso('2026-12-07T20:00:00Z')).toBe('nenhum'); // 17:00
    expect(aviso('2026-12-08T01:00:00Z')).toBe('nenhum'); // 22:00
  });

  it('domingo fechado => nenhum', () => {
    expect(aviso('2026-12-06T15:00:00Z')).toBe('nenhum');
  });

  it('ponto de ontem não conta como entrada de hoje', () => {
    const ontem = [entrada('2026-12-07T12:00:00Z'), saida('2026-12-07T20:00:00Z')];
    expect(aviso('2026-12-08T12:30:00Z', ontem)).toBe('bater_entrada');
  });

  it('entrada de outro dia ainda em aberto => nenhum (a próxima batida seria saída, não entrada)', () => {
    expect(
      avisoDePonto({ horario: HORARIO_COMERCIAL_PADRAO, pontosDeHoje: [], agora: new Date('2026-12-08T12:30:00Z'), fuso: FUSO, emAbertoDeOutroDia: true }),
    ).toBe('nenhum');
  });
});

describe('avisoDePonto: saída (D-G8 b)', () => {
  const entrou = [entrada('2026-12-07T12:05:00Z')]; // 09:05

  it('dia que fecha 17h: 16h44 => nenhum; 16h45 => marcar_saida', () => {
    expect(aviso('2026-12-07T19:44:00Z', entrou)).toBe('nenhum');
    expect(aviso('2026-12-07T19:45:00Z', entrou)).toBe('marcar_saida');
    expect(aviso('2026-12-07T19:59:00Z', entrou)).toBe('marcar_saida');
  });

  it('dia que fecha 16h: 15h44 => nenhum; 15h45 => marcar_saida', () => {
    const fecha16: DiaDoHorario[] = HORARIO_COMERCIAL_PADRAO.map((d, i) => (i === 1 ? { abre: '09:00', fecha: '16:00' } : d));
    expect(aviso('2026-12-07T18:44:00Z', entrou, fecha16)).toBe('nenhum');
    expect(aviso('2026-12-07T18:45:00Z', entrou, fecha16)).toBe('marcar_saida');
  });

  it('o fim usado é o do próprio dia: terça (17h) não herda a segunda (16h)', () => {
    const fecha16: DiaDoHorario[] = HORARIO_COMERCIAL_PADRAO.map((d, i) => (i === 1 ? { abre: '09:00', fecha: '16:00' } : d));
    const terca = [entrada('2026-12-08T12:05:00Z')];
    expect(aviso('2026-12-08T18:45:00Z', terca, fecha16)).toBe('nenhum'); // 15:45 de terça
    expect(aviso('2026-12-08T19:45:00Z', terca, fecha16)).toBe('marcar_saida'); // 16:45
  });

  it('já saiu => nenhum', () => {
    const saiu = [...entrou, saida('2026-12-07T19:00:00Z')];
    expect(aviso('2026-12-07T19:50:00Z', saiu)).toBe('nenhum');
  });

  it('saiu e voltou (nova entrada em aberto) => marcar_saida perto do fim', () => {
    const voltou = [...entrou, saida('2026-12-07T15:00:00Z'), entrada('2026-12-07T16:00:00Z')];
    expect(aviso('2026-12-07T19:50:00Z', voltou)).toBe('marcar_saida');
    expect(aviso('2026-12-07T19:00:00Z', voltou)).toBe('nenhum');
  });

  it('a ordem em que os pontos chegam não importa', () => {
    const saiu = [saida('2026-12-07T19:00:00Z'), entrada('2026-12-07T12:05:00Z')];
    expect(aviso('2026-12-07T19:50:00Z', saiu)).toBe('nenhum');
  });

  it('depois do fechamento, mesmo com entrada em aberto => nenhum (fora do expediente)', () => {
    expect(aviso('2026-12-07T20:00:00Z', entrou)).toBe('nenhum');
  });
});

describe('avisoDePonto: perto da meia-noite UTC no fuso de São Paulo', () => {
  // Segunda 00:00–23:59 para o dia civil de SP atravessar a virada do UTC dentro do expediente.
  const quaseTodoODia: DiaDoHorario[] = HORARIO_COMERCIAL_PADRAO.map((d, i) => (i === 1 ? { abre: '00:00', fecha: '23:59' } : d));

  it('segunda 23:30 em SP já é terça no UTC: ainda vale o expediente de segunda', () => {
    expect(aviso('2026-12-08T02:30:00Z', [], quaseTodoODia)).toBe('bater_entrada');
  });

  it('entrada de segunda 20:30 SP (terça no UTC) e agora 23:45 SP => marcar_saida (mesmo dia civil)', () => {
    expect(aviso('2026-12-08T02:45:00Z', [entrada('2026-12-07T23:30:00Z')], quaseTodoODia)).toBe('marcar_saida');
    expect(aviso('2026-12-08T02:43:00Z', [entrada('2026-12-07T23:30:00Z')], quaseTodoODia)).toBe('nenhum'); // 23:43
  });

  it('domingo 23:30 em SP já é segunda no UTC: vale o domingo (fechado)', () => {
    expect(aviso('2026-12-07T02:30:00Z', [], quaseTodoODia)).toBe('nenhum');
  });
});
