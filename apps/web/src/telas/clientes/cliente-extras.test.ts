import { describe, expect, it } from 'vitest';
import {
  EXTRAS_VAZIOS,
  enderecoEmLinhas,
  errosDosExtras,
  extrasDaFicha,
  extrasParaApi,
  formatarCpf,
  mascararCepDigitando,
  mascararCpfDigitando,
} from './cliente-extras';

const HOJE = '2026-12-02';

describe('máscaras ao digitar', () => {
  it('CPF vira 000.000.000-00 e corta no 11º dígito', () => {
    expect(mascararCpfDigitando('')).toBe('');
    expect(mascararCpfDigitando('123')).toBe('123');
    expect(mascararCpfDigitando('1234')).toBe('123.4');
    expect(mascararCpfDigitando('1234567')).toBe('123.456.7');
    expect(mascararCpfDigitando('1234567890')).toBe('123.456.789-0');
    expect(mascararCpfDigitando('123.456.789-09999')).toBe('123.456.789-09');
    expect(mascararCpfDigitando('12a3')).toBe('123');
  });

  it('CEP vira 00000-000 e corta no 8º dígito', () => {
    expect(mascararCepDigitando('01310')).toBe('01310');
    expect(mascararCepDigitando('013101')).toBe('01310-1');
    expect(mascararCepDigitando('01310-100999')).toBe('01310-100');
  });

  it('formata o CPF guardado (11 dígitos) para a ficha', () => {
    expect(formatarCpf('52998224725')).toBe('529.982.247-25');
  });
});

describe('validação dos dados extras', () => {
  it('tudo vazio é válido (os extras são opcionais)', () => {
    expect(errosDosExtras(EXTRAS_VAZIOS, HOJE)).toEqual({});
  });

  it('CPF com dígito verificador errado é recusado; com máscara e válido passa', () => {
    expect(errosDosExtras({ ...EXTRAS_VAZIOS, cpf: '529.982.247-26' }, HOJE).cpf).toMatch(/CPF/);
    expect(errosDosExtras({ ...EXTRAS_VAZIOS, cpf: '111.111.111-11' }, HOJE).cpf).toMatch(/CPF/);
    expect(errosDosExtras({ ...EXTRAS_VAZIOS, cpf: '529.982.247-25' }, HOJE).cpf).toBeUndefined();
  });

  it('aniversário futuro ou antes de 1900 é recusado; hoje passa', () => {
    expect(errosDosExtras({ ...EXTRAS_VAZIOS, nascimento: '2026-12-03' }, HOJE).nascimento).toMatch(/aniversário/i);
    expect(errosDosExtras({ ...EXTRAS_VAZIOS, nascimento: '1899-12-31' }, HOJE).nascimento).toMatch(/aniversário/i);
    expect(errosDosExtras({ ...EXTRAS_VAZIOS, nascimento: HOJE }, HOJE).nascimento).toBeUndefined();
  });

  it('CEP incompleto e UF desconhecida são recusados', () => {
    expect(errosDosExtras({ ...EXTRAS_VAZIOS, cep: '01310' }, HOJE).cep).toMatch(/8 dígitos/);
    expect(errosDosExtras({ ...EXTRAS_VAZIOS, cep: '01310-100' }, HOJE).cep).toBeUndefined();
    expect(errosDosExtras({ ...EXTRAS_VAZIOS, uf: 'XX' }, HOJE).uf).toMatch(/UF/);
    expect(errosDosExtras({ ...EXTRAS_VAZIOS, uf: 'sp' }, HOJE).uf).toBeUndefined();
  });
});

describe('corpo da API', () => {
  const cheio = {
    cpf: '529.982.247-25',
    nascimento: '1990-05-17',
    cep: '01310-100',
    logradouro: ' Avenida Paulista ',
    numero: '1000',
    complemento: '',
    bairro: 'Bela Vista',
    cidade: 'São Paulo',
    uf: 'sp',
  };

  it('novo cadastro: manda só o que foi preenchido (campo vazio fica de fora)', () => {
    expect(extrasParaApi(EXTRAS_VAZIOS, 'novo')).toEqual({});
    expect(extrasParaApi(cheio, 'novo')).toEqual({
      cpf: '529.982.247-25',
      nascimento: '1990-05-17',
      cep: '01310-100',
      logradouro: 'Avenida Paulista',
      numero: '1000',
      bairro: 'Bela Vista',
      cidade: 'São Paulo',
      uf: 'SP',
    });
  });

  it('edição: campo vazio vira null (apaga), preenchido vai aparado', () => {
    const corpo = extrasParaApi({ ...cheio, cpf: '' }, 'editar');
    expect(corpo.cpf).toBeNull();
    expect(corpo.complemento).toBeNull();
    expect(corpo.logradouro).toBe('Avenida Paulista');
    expect(Object.keys(extrasParaApi(EXTRAS_VAZIOS, 'editar'))).toHaveLength(9);
  });
});

describe('ficha', () => {
  const vazia = {
    cpf: null, nascimento: null, cep: null, logradouro: null, numero: null,
    complemento: null, bairro: null, cidade: null, uf: null,
  };

  it('extrasDaFicha prepara os campos da edição com máscara', () => {
    expect(extrasDaFicha({ ...vazia, cpf: '52998224725', cep: '01310100', nascimento: '1990-05-17' })).toMatchObject({
      cpf: '529.982.247-25',
      cep: '01310-100',
      nascimento: '1990-05-17',
      logradouro: '',
    });
  });

  it('endereço em linhas só com o que existe; sem nada, nenhuma linha', () => {
    expect(enderecoEmLinhas(vazia)).toEqual([]);
    expect(
      enderecoEmLinhas({
        cep: '01310100', logradouro: 'Avenida Paulista', numero: '1000', complemento: 'Sala 2',
        bairro: 'Bela Vista', cidade: 'São Paulo', uf: 'SP',
      }),
    ).toEqual(['Avenida Paulista, 1000 · Sala 2', 'Bela Vista · São Paulo/SP', 'CEP 01310-100']);
    expect(enderecoEmLinhas({ ...vazia, cep: '01310100' })).toEqual(['CEP 01310-100']);
  });
});
