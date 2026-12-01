import { describe, expect, it } from 'vitest';
import { codigoValorEixoSchema, valorEixoNovoSchema, validarNomeValorEixo } from './eixos-grade.js';

// PR14a: nome longo só com código; sem código vale a regra antiga (1 a 3 letras/números, em maiúsculas).
describe('validarNomeValorEixo com código', () => {
  it('texto com código aceita nome longo e preserva a grafia', () => {
    expect(validarNomeValorEixo('texto', ' Slim ', 'SLI')).toBe('Slim');
  });
  it('texto sem código segue a regra antiga', () => {
    expect(validarNomeValorEixo('texto', 'ab')).toBe('AB');
    expect(() => validarNomeValorEixo('texto', 'Slim')).toThrow();
  });
  it('tamanho e cor não aceitam código', () => {
    expect(() => validarNomeValorEixo('tamanho', 'GG', 'GG')).toThrow();
    expect(() => validarNomeValorEixo('cor', 'Preto', 'PRE')).toThrow();
  });
  it('nome com mais de 30 caracteres é recusado mesmo com código', () => {
    expect(() => validarNomeValorEixo('texto', 'x'.repeat(31), 'XXX')).toThrow();
  });
});

describe('codigoValorEixoSchema e corpo de novo valor', () => {
  it('normaliza para maiúsculas e recusa fora de 1 a 3 letras/números', () => {
    expect(codigoValorEixoSchema.parse('sli')).toBe('SLI');
    for (const ruim of ['', 'ABCD', 'a-b', 'çã']) expect(codigoValorEixoSchema.safeParse(ruim).success).toBe(false);
  });
  it('corpo aceita codigo opcional e nulo', () => {
    expect(valorEixoNovoSchema.safeParse({ nome: 'Slim', codigo: 'SLI' }).success).toBe(true);
    expect(valorEixoNovoSchema.safeParse({ nome: 'Slim', codigo: null }).success).toBe(true);
    expect(valorEixoNovoSchema.safeParse({ nome: 'Slim' }).success).toBe(true);
  });
});
