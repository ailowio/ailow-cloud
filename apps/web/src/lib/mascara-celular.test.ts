import { describe, expect, it } from 'vitest';
import { normalizarCelular } from '@ailow/shared/puro';
import { aplicarMascaraCelular, mascararDigitando } from './mascara-celular';

// D-V6 (VF-B1): máscara ao digitar; a API continua recebendo só dígitos (normalizarCelular inalterado).
describe('mascararDigitando', () => {
  it.each([
    ['', ''],
    ['(', ''],
    ['1', '(1'],
    ['11', '(11'],
    ['119', '(11) 9'],
    ['1191234', '(11) 91234'],
    ['11912345', '(11) 91234-5'],
    ['11912345678', '(11) 91234-5678'],
  ])('dígitos parciais %j -> %j', (entrada, esperado) => {
    expect(mascararDigitando(entrada)).toBe(esperado);
  });

  it('mais de 11 dígitos corta no 11º', () => {
    expect(mascararDigitando('119123456789999')).toBe('(11) 91234-5678');
  });

  it.each([
    ['+55 11 91234-5678', '(11) 91234-5678'],
    ['+5511912345678', '(11) 91234-5678'],
    ['5511912345678', '(11) 91234-5678'],
    ['11 91234 5678', '(11) 91234-5678'],
    ['11-91234-5678', '(11) 91234-5678'],
    ['(11) 91234-5678', '(11) 91234-5678'],
    [' 11 9 1234 5678 ', '(11) 91234-5678'],
  ])('colar %j -> %j', (entrada, esperado) => {
    expect(mascararDigitando(entrada)).toBe(esperado);
  });

  it('DDD 55 digitado à mão não é confundido com o código do país', () => {
    expect(mascararDigitando('55')).toBe('(55');
    expect(mascararDigitando('55912345678')).toBe('(55) 91234-5678');
  });

  it('ignora letras e símbolos', () => {
    expect(mascararDigitando('abc11x9!')).toBe('(11) 9');
  });

  it('o texto mascarado vira o celular que a API espera', () => {
    expect(normalizarCelular(mascararDigitando('+55 (11) 91234-5678'))).toBe('11912345678');
  });
});

describe('aplicarMascaraCelular (cursor)', () => {
  it('digitar no fim: cursor fica no fim', () => {
    expect(aplicarMascaraCelular('(11) 912345', 11, '(11) 91234')).toEqual({ texto: '(11) 91234-5', cursor: 12 });
  });

  it('apagar no meio mantém o cursor no mesmo dígito', () => {
    // "(11) 91234-5678", apaga o "2" (índice 8) com o cursor depois dele
    const r = aplicarMascaraCelular('(11) 9134-5678', 8, '(11) 91234-5678');
    expect(r.texto).toBe('(11) 91345-678');
    expect(r.cursor).toBe(8);
  });

  it('digitar no meio não joga o cursor para o fim', () => {
    // insere "0" depois do "1" do DDD: "(1" + "0" + "1) 91234-5678"
    const r = aplicarMascaraCelular('(101) 91234-5678', 3, '(11) 91234-5678');
    expect(r.texto).toBe('(10) 19123-4567');
    expect(r.cursor).toBe(3);
  });

  it('Backspace sobre um separador apaga o dígito anterior (não trava)', () => {
    // "(11) 91234-5678" com Backspace sobre "-" (índice 10): sobra "(11) 912345678" e o cursor em 10
    const r = aplicarMascaraCelular('(11) 912345678', 10, '(11) 91234-5678');
    expect(r.texto).toBe('(11) 91235-678');
    expect(r.cursor).toBe(9);
  });

  it('apagar tudo deixa vazio', () => {
    expect(aplicarMascaraCelular('', 0, '(1')).toEqual({ texto: '', cursor: 0 });
  });

  it('colar por cima de um valor cheio respeita o corte em 11 dígitos', () => {
    const r = aplicarMascaraCelular('+55 11 91234-5678', 17, '');
    expect(r.texto).toBe('(11) 91234-5678');
    expect(r.cursor).toBe(15);
  });
});
