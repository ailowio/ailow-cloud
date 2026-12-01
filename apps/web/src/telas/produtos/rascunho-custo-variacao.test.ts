import { describe, expect, it } from 'vitest';
import { chaveRascunho, gravarRascunho, lerRascunho, type ArmazemTexto, type DadosRascunho } from './rascunho-produto';

// PR15: o rascunho do PR12 passa a guardar os custos por variação (campo opcional, mesma versão v1).

const AGORA = Date.UTC(2026, 11, 1, 15, 0, 0);

function armazem(): ArmazemTexto & { itens: Map<string, string> } {
  const itens = new Map<string, string>();
  return {
    itens,
    getItem: (k) => itens.get(k) ?? null,
    setItem: (k, v) => void itens.set(k, v),
    removeItem: (k) => void itens.delete(k),
  };
}

const base: DadosRascunho = {
  passo: 'custo',
  passos: ['categoria', 'modelo', 'tamanhos', 'cores', 'grade', 'custo', 'preco', 'estoque'],
  categoriaId: null,
  nome: 'Peça',
  porte: null,
  atributos: [],
  tamanhos: ['P', 'M'],
  tamanhosExtras: [],
  cores: ['Preto'],
  coresExtras: [],
  escolhasExtras: {},
  custo: 4500,
  preco: null,
  markupTexto: '100',
  ultimaEdicao: 'markup',
  fornecedor: '',
  linhas: {},
};

describe('rascunho com custo por variação', () => {
  it('grava e lê de volta os custos por variação', () => {
    const a = armazem();
    const dados: DadosRascunho = { ...base, custosVariacao: { 'P|preto': 5000 } };
    gravarRascunho(a, 'u1', dados, AGORA);
    expect(lerRascunho(a, 'u1', AGORA + 1)?.dados.custosVariacao).toEqual({ 'P|preto': 5000 });
  });

  it('rascunho v1 antigo, sem o campo, continua valendo', () => {
    const a = armazem();
    a.setItem(chaveRascunho('u1'), JSON.stringify({ v: 1, salvoEm: AGORA, dados: base }));
    const lido = lerRascunho(a, 'u1', AGORA + 1);
    expect(lido).not.toBeNull();
    expect(lido?.dados.custosVariacao).toBeUndefined();
  });

  it('custo por variação que não é inteiro não negativo invalida o rascunho', () => {
    for (const ruim of [{ 'P|preto': 12.5 }, { 'P|preto': -1 }, { 'P|preto': 'x' }, [1], 'x']) {
      const a = armazem();
      a.setItem(chaveRascunho('u1'), JSON.stringify({ v: 1, salvoEm: AGORA, dados: { ...base, custosVariacao: ruim } }));
      expect(lerRascunho(a, 'u1', AGORA + 1), JSON.stringify(ruim)).toBeNull();
    }
  });
});
