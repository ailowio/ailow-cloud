import { describe, expect, it } from 'vitest';
import { PRESET_MODELAGEM, extrasComCodigo, linhaDoProduto } from './modelagem';

// PR14 / D-P1: porte nulo não aparece; produto legado com porte continua exibindo; o extra vai para a API pelo código.
describe('linhaDoProduto', () => {
  const base = { categoria_nome: 'Sutiã', numero: 7 };
  it('sem porte (nulo) não escreve "Sem modelagem"', () => {
    expect(linhaDoProduto({ ...base, porte: null })).toBe('Sutiã · nº 0007');
  });
  it('legado com porte continua mostrando Slim ou Plus', () => {
    expect(linhaDoProduto({ ...base, porte: 'slim' })).toBe('Sutiã · Slim · nº 0007');
    expect(linhaDoProduto({ ...base, porte: 'plus' })).toBe('Sutiã · Plus · nº 0007');
  });
});

describe('extrasComCodigo', () => {
  const eixos = [
    { slug: 'modelagem', nome: 'Modelagem', valores: ['Slim', 'Plus'], codigos: { Slim: 'SLI', Plus: 'PLU' } as Record<string, string> },
    { slug: 'taca', nome: 'Taça', valores: ['A'], codigos: {} as Record<string, string> },
  ];
  it('troca o nome pelo código quando o valor tem código e mantém o nome quando não tem', () => {
    const r = extrasComCodigo(
      [{ tamanho: 'M', cor: 'Preto', estoque_inicial: 1, estoque_minimo: 0, extras: [{ slug: 'modelagem', valor: 'Slim' }, { slug: 'taca', valor: 'A' }] }],
      eixos,
    );
    expect(r[0]?.extras).toEqual([
      { slug: 'modelagem', valor: 'SLI' },
      { slug: 'taca', valor: 'A' },
    ]);
  });
});

describe('PRESET_MODELAGEM', () => {
  it('é o eixo Modelagem com Slim = SLI e Plus = PLU', () => {
    expect(PRESET_MODELAGEM).toEqual({
      nome: 'Modelagem',
      valores: [
        { nome: 'Slim', codigo: 'SLI' },
        { nome: 'Plus', codigo: 'PLU' },
      ],
    });
  });
});
