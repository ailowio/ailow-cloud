import { describe, expect, it } from 'vitest';
import {
  NASCIMENTO_MINIMO,
  UFS,
  clienteEditarSchema,
  clienteNovoSchema,
  mascararCpf,
  nascimentoValido,
  normalizarCep,
  normalizarCpf,
} from './clientes.js';

// S07 / G2 / D-G2: CPF, aniversário e endereço do cliente (ADR 021). Regras puras e contrato.
describe('CPF', () => {
  it.each(['529.982.247-25', '52998224725', ' 529.982.247-25 ', '111.444.777-35', '12345678909'])(
    'aceita %s e devolve só os 11 dígitos',
    (v) => {
      expect(normalizarCpf(v)).toBe(v.replace(/\D/g, ''));
    },
  );

  it.each([
    ['dígito verificador errado', '529.982.247-26'],
    ['2º dígito errado', '52998224724'],
    ['todos iguais 111.111.111-11', '111.111.111-11'],
    ['todos iguais 00000000000', '00000000000'],
    ['curto', '1234567890'],
    ['longo', '123456789012'],
    ['com letra', '529.982.247-2a'],
    ['vazio', ''],
    ['pontuação estranha', '529/982/247-25'],
  ])('recusa %s', (_n, v) => {
    expect(normalizarCpf(v)).toBeNull();
  });

  it('mascara mostrando só o miolo: ***.456.789-**', () => {
    expect(mascararCpf('12345678909')).toBe('***.456.789-**');
  });
});

describe('CEP', () => {
  it('normaliza para 8 dígitos, com ou sem hífen', () => {
    expect(normalizarCep('01310-100')).toBe('01310100');
    expect(normalizarCep('01310100')).toBe('01310100');
  });
  it.each(['0131010', '013101000', 'abcdefgh', ''])('recusa %s', (v) => {
    expect(normalizarCep(v)).toBeNull();
  });
});

describe('aniversário', () => {
  const hoje = '2026-12-01';
  it.each(['1990-05-17', '1900-01-01', '2026-12-01', '2024-02-29'])('aceita %s', (v) => {
    expect(nascimentoValido(v, hoje)).toBe(true);
  });
  it.each([
    ['futuro', '2026-12-02'],
    ['antes de 1900', '1899-12-31'],
    ['29/02 de ano não bissexto', '2023-02-29'],
    ['mês 13', '2000-13-01'],
    ['formato brasileiro', '17/05/1990'],
    ['lixo', 'ontem'],
  ])('recusa %s', (_n, v) => {
    expect(nascimentoValido(v, hoje)).toBe(false);
  });
  it('exporta o limite inferior', () => {
    expect(NASCIMENTO_MINIMO).toBe('1900-01-01');
  });
});

describe('contrato de entrada', () => {
  const base = { nome: 'Ana', celular: '11912345678' };

  it('criação com só nome e celular continua valendo; extras ficam de fora', () => {
    const r = clienteNovoSchema.parse(base);
    expect(r.cpf).toBeUndefined();
    expect(r.nascimento).toBeUndefined();
  });

  it('normaliza CPF, CEP e UF; texto vazio vira null', () => {
    const r = clienteNovoSchema.parse({
      ...base,
      cpf: '529.982.247-25',
      nascimento: '1990-05-17',
      cep: '01310-100',
      logradouro: ' Avenida Paulista ',
      numero: '1000',
      complemento: '',
      bairro: 'Bela Vista',
      cidade: 'São Paulo',
      uf: 'sp',
    });
    expect(r).toMatchObject({
      cpf: '52998224725',
      cep: '01310100',
      logradouro: 'Avenida Paulista',
      complemento: null,
      uf: 'SP',
    });
  });

  it.each([
    ['CPF inválido', { cpf: '111.111.111-11' }],
    ['nascimento futuro', { nascimento: '2999-01-01' }],
    ['nascimento antes de 1900', { nascimento: '1850-01-01' }],
    ['UF inexistente', { uf: 'XX' }],
    ['CEP curto', { cep: '123' }],
    ['logradouro enorme', { logradouro: 'x'.repeat(101) }],
  ])('recusa %s', (_n, extra) => {
    expect(clienteNovoSchema.safeParse({ ...base, ...extra }).success).toBe(false);
    expect(clienteEditarSchema.safeParse({ ...base, ...extra }).success).toBe(false);
  });

  it('as 27 UFs são aceitas', () => {
    expect(UFS).toHaveLength(27);
    for (const uf of UFS) expect(clienteEditarSchema.safeParse({ ...base, uf }).success).toBe(true);
  });

  it('edição aceita null para apagar um campo e distingue de ausente', () => {
    const r = clienteEditarSchema.parse({ ...base, cpf: null });
    expect(r.cpf).toBeNull();
    expect('nascimento' in r).toBe(false);
  });
});
