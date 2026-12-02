import { describe, expect, it } from 'vitest';
import { rotuloStatusConta } from './rotulos';

describe('rotuloStatusConta (S21)', () => {
  it('a conta aberta é "Em aberto" nos dois lados', () => {
    expect(rotuloStatusConta('aberto', 'saida')).toBe('Em aberto');
    expect(rotuloStatusConta('aberto', 'entrada')).toBe('Em aberto');
  });
  it('paga é "Paga" na saída e "Recebida" na entrada', () => {
    expect(rotuloStatusConta('pago', 'saida')).toBe('Paga');
    expect(rotuloStatusConta('pago', 'entrada')).toBe('Recebida');
  });
  it('estornada é "Cancelada"', () => {
    expect(rotuloStatusConta('estornado', 'saida')).toBe('Cancelada');
  });
});
