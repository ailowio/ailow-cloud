import { describe, expect, it } from 'vitest';
import { formatarCnpj } from './formato-cnpj';

describe('formatarCnpj (S33 · D9)', () => {
  it('formata 14 dígitos, com ou sem máscara', () => {
    expect(formatarCnpj('12345678000195')).toBe('12.345.678/0001-95');
    expect(formatarCnpj('12.345.678/0001-95')).toBe('12.345.678/0001-95');
  });

  it('devolve como veio quando não tem 14 dígitos', () => {
    expect(formatarCnpj('123')).toBe('123');
    expect(formatarCnpj('')).toBe('');
  });
});
