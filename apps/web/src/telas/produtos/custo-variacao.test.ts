import { describe, expect, it } from 'vitest';
import { combinacoesComExtras, skusDoFormulario } from './grade';
import {
  custosParaEnvio,
  filtrarVariacoes,
  opcoesDeFiltro,
  quantasComCustoProprio,
  rotuloVariacao,
} from './custo-variacao';

// PR15 / D-P2: custo geral + ajuste por variação. O passo "Quanto custou?" guarda só o que a pessoa digitou por
// variação (chave = chaveSku); ao salvar, só as que diferem do custo geral levam `custo_centavos` (RN-01: centavos inteiros).

const grade = combinacoesComExtras(['P', 'M'], ['Preto', 'Nude'], []);

describe('custosParaEnvio', () => {
  it('só as variações com custo diferente do geral seguem; igual ao geral = herda', () => {
    const r = custosParaEnvio({ 'P|preto': 5000, 'M|nude': 4500 }, 4500, grade);
    expect(r).toEqual({ 'P|preto': 5000 });
  });

  it('descarta custo de variação que saiu da grade e valor que não é inteiro não negativo', () => {
    const r = custosParaEnvio({ 'G|preto': 5000, 'P|nude': 12.5, 'M|preto': -1, 'M|nude': 0 }, 4500, grade);
    expect(r).toEqual({ 'M|nude': 0 });
  });

  it('sem custo geral nada é enviado (a tela nem deixa continuar)', () => {
    expect(custosParaEnvio({ 'P|preto': 5000 }, null, grade)).toEqual({});
  });
});

describe('skusDoFormulario com custo por variação', () => {
  const linhas = Object.fromEntries(grade.map((c) => [c.chave, { inicial: '1', minimo: '0' }]));

  it('4 variações, 1 com custo diferente: só ela leva custo_centavos', () => {
    const { skus, pendentes } = skusDoFormulario(['P', 'M'], ['Preto', 'Nude'], linhas, [], { 'P|preto': 5000 });
    expect(pendentes).toBe(0);
    expect(skus).toHaveLength(4);
    const comCusto = skus.filter((s) => 'custo_centavos' in s);
    expect(comCusto).toHaveLength(1);
    expect(comCusto[0]).toMatchObject({ tamanho: 'P', cor: 'Preto', custo_centavos: 5000 });
  });

  it('sem custos por variação o corpo continua igual ao de antes', () => {
    const { skus } = skusDoFormulario(['P', 'M'], ['Preto', 'Nude'], linhas, []);
    expect(skus.every((s) => !('custo_centavos' in s))).toBe(true);
  });
});

describe('lista de variações utilizável com 128 variações', () => {
  const tamanhos = ['P', 'M', 'G', 'GG', '40', '42', '44', '46'];
  const cores = ['Preto', 'Nude', 'Branco', 'Vinho', 'Rosa', 'Azul', 'Chocolate', 'Vermelho'];
  const grande = combinacoesComExtras(tamanhos, cores, [
    { slug: 'modelagem', valores: ['Slim', 'Plus'] },
  ]);

  it('são 128 variações e o filtro por tamanho e por cor as reduz', () => {
    expect(grande).toHaveLength(128);
    expect(filtrarVariacoes(grande, { tamanho: 'M', cor: null })).toHaveLength(16);
    expect(filtrarVariacoes(grande, { tamanho: null, cor: 'Preto' })).toHaveLength(16);
    expect(filtrarVariacoes(grande, { tamanho: 'M', cor: 'Preto' })).toHaveLength(2);
    expect(filtrarVariacoes(grande, { tamanho: null, cor: null })).toHaveLength(128);
  });

  it('as opções de filtro vêm da própria grade, sem repetir', () => {
    const o = opcoesDeFiltro(grande);
    expect(o.tamanhos).toHaveLength(8);
    expect(o.cores).toHaveLength(8);
  });
});

describe('rótulo e contagem', () => {
  it('rótulo traz tamanho · cor · extras', () => {
    const c = combinacoesComExtras(['M'], ['Preto'], [{ slug: 'modelagem', valores: ['Slim'] }])[0]!;
    expect(rotuloVariacao(c)).toBe('M · Preto · Slim');
    expect(rotuloVariacao(grade[0]!)).toBe('P · Preto');
  });

  it('conta quantas usam custo próprio (diferente do geral)', () => {
    expect(quantasComCustoProprio({ 'P|preto': 5000, 'M|nude': 4500 }, 4500, grade)).toBe(1);
    expect(quantasComCustoProprio({}, 4500, grade)).toBe(0);
  });
});
