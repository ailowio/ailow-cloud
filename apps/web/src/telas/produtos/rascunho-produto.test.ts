import { describe, expect, it } from 'vitest';
import {
  VALIDADE_RASCUNHO_MS,
  apagarRascunho,
  chaveRascunho,
  gravarRascunho,
  lerRascunho,
  rascunhoTemConteudo,
  type ArmazemTexto,
  type DadosRascunho,
} from './rascunho-produto';

// PR12: o produto só nasce no último passo (POST único); com dezenas de variações, uma queda de internet ou um
// recarregar perderia tudo. O rascunho vive no aparelho, por usuário, versionado e com validade de 7 dias.

const AGORA = Date.UTC(2026, 11, 1, 15, 0, 0);

function armazemEmMemoria(): ArmazemTexto & { itens: Map<string, string> } {
  const itens = new Map<string, string>();
  return {
    itens,
    getItem: (k) => itens.get(k) ?? null,
    setItem: (k, v) => void itens.set(k, v),
    removeItem: (k) => void itens.delete(k),
  };
}

const dados: DadosRascunho = {
  passo: 'estoque',
  passos: ['categoria', 'modelo', 'tamanhos', 'cores', 'grade', 'custo', 'preco', 'estoque'],
  categoriaId: '0b9d6f0e-7c52-4c45-9f43-0d2d9b9a1111',
  nome: 'Tomara que caia Essência',
  porte: 'slim',
  atributos: ['Bojo'],
  tamanhos: ['P', 'M'],
  tamanhosExtras: ['XXG'],
  cores: ['Preto', 'Nude'],
  coresExtras: ['Vinho'],
  escolhasExtras: { modelagem: ['Slim'] },
  custo: 4500,
  preco: 9000,
  markupTexto: '100',
  ultimaEdicao: 'preco',
  fornecedor: 'Fornecedor X',
  linhas: { 'P|Preto': { inicial: '5', minimo: '1' }, 'M|Nude': { inicial: '3', minimo: '' } },
};

describe('rascunho do novo produto', () => {
  it('a chave é por usuário (o usuário pertence a uma única empresa) e traz a versão', () => {
    expect(chaveRascunho('u1')).not.toBe(chaveRascunho('u2'));
    expect(chaveRascunho('u1')).toContain('u1');
  });

  it('grava e lê de volta exatamente o que o Dono digitou, com a data do salvamento', () => {
    const a = armazemEmMemoria();
    gravarRascunho(a, 'u1', dados, AGORA);
    const lido = lerRascunho(a, 'u1', AGORA + 1000);
    expect(lido?.dados).toEqual(dados);
    expect(lido?.salvoEm).toBe(AGORA);
  });

  it('o texto gravado tem o formato {v:1, salvoEm, dados} e nada além dos campos do assistente', () => {
    const a = armazemEmMemoria();
    gravarRascunho(a, 'u1', dados, AGORA);
    const bruto = JSON.parse(a.itens.get(chaveRascunho('u1')) as string) as Record<string, unknown>;
    expect(Object.keys(bruto).sort()).toEqual(['dados', 'salvoEm', 'v']);
    expect(bruto.v).toBe(1);
    expect(Object.keys(bruto.dados as object).sort()).toEqual(Object.keys(dados).sort());
  });

  it('outro usuário não enxerga o rascunho', () => {
    const a = armazemEmMemoria();
    gravarRascunho(a, 'u1', dados, AGORA);
    expect(lerRascunho(a, 'u2', AGORA)).toBeNull();
  });

  it('expira em 7 dias: no limite ainda vale, um milissegundo depois não', () => {
    const a = armazemEmMemoria();
    gravarRascunho(a, 'u1', dados, AGORA);
    expect(VALIDADE_RASCUNHO_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(lerRascunho(a, 'u1', AGORA + VALIDADE_RASCUNHO_MS)).not.toBeNull();
    expect(lerRascunho(a, 'u1', AGORA + VALIDADE_RASCUNHO_MS + 1)).toBeNull();
  });

  it('versão diferente é ignorada', () => {
    const a = armazemEmMemoria();
    a.setItem(chaveRascunho('u1'), JSON.stringify({ v: 2, salvoEm: AGORA, dados }));
    expect(lerRascunho(a, 'u1', AGORA)).toBeNull();
  });

  it('texto inválido, JSON quebrado e formato errado são ignorados sem lançar erro', () => {
    const a = armazemEmMemoria();
    const k = chaveRascunho('u1');
    for (const ruim of [
      '{não é json',
      'null',
      '[]',
      JSON.stringify({ v: 1 }),
      JSON.stringify({ v: 1, salvoEm: 'ontem', dados }),
      JSON.stringify({ v: 1, salvoEm: AGORA, dados: { ...dados, tamanhos: 'P' } }),
      JSON.stringify({ v: 1, salvoEm: AGORA, dados: { ...dados, linhas: { 'P|Preto': { inicial: 5, minimo: '1' } } } }),
      JSON.stringify({ v: 1, salvoEm: AGORA, dados: { ...dados, custo: '45' } }),
      JSON.stringify({ v: 1, salvoEm: AGORA, dados: { ...dados, porte: 'gigante' } }),
    ]) {
      a.setItem(k, ruim);
      expect(lerRascunho(a, 'u1', AGORA), ruim).toBeNull();
    }
  });

  it('data de salvamento no futuro (relógio mexido) é ignorada', () => {
    const a = armazemEmMemoria();
    gravarRascunho(a, 'u1', dados, AGORA + 60_000);
    expect(lerRascunho(a, 'u1', AGORA)).toBeNull();
  });

  it('apagar remove só o rascunho daquele usuário', () => {
    const a = armazemEmMemoria();
    gravarRascunho(a, 'u1', dados, AGORA);
    gravarRascunho(a, 'u2', dados, AGORA);
    apagarRascunho(a, 'u1');
    expect(lerRascunho(a, 'u1', AGORA)).toBeNull();
    expect(lerRascunho(a, 'u2', AGORA)).not.toBeNull();
  });

  it('armazenamento indisponível (modo privado, cota cheia) nunca derruba o assistente', () => {
    const quebrado: ArmazemTexto = {
      getItem: () => {
        throw new Error('negado');
      },
      setItem: () => {
        throw new Error('cota');
      },
      removeItem: () => {
        throw new Error('negado');
      },
    };
    expect(() => gravarRascunho(quebrado, 'u1', dados, AGORA)).not.toThrow();
    expect(() => apagarRascunho(quebrado, 'u1')).not.toThrow();
    expect(lerRascunho(quebrado, 'u1', AGORA)).toBeNull();
    expect(lerRascunho(null, 'u1', AGORA)).toBeNull();
  });

  it('só vale guardar quando a pessoa já escolheu a categoria ou digitou o nome', () => {
    const vazio: DadosRascunho = { ...dados, passo: 'categoria', categoriaId: null, nome: '  ', linhas: {} };
    expect(rascunhoTemConteudo(vazio)).toBe(false);
    expect(rascunhoTemConteudo({ ...vazio, categoriaId: 'x' })).toBe(true);
    expect(rascunhoTemConteudo({ ...vazio, nome: 'Algo' })).toBe(true);
  });
});
