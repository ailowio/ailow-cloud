import { describe, expect, it } from 'vitest';
import type { ArmazemTexto } from '../produtos/rascunho-produto';
import {
  VALIDADE_RASCUNHO_PEDIDO_MS,
  apagarRascunhoPedido,
  chaveRascunhoPedido,
  gravarRascunhoPedido,
  lerRascunhoPedido,
  rascunhoPedidoTemConteudo,
  type DadosRascunhoPedido,
} from './rascunho-pedido';

// S30 · D4, A8: o pedido de compra só nasce no último passo; sair e voltar guarda o que já foi escolhido (fornecedor,
// peças, quantidades, custos e o passo), no aparelho, por usuário, versionado e com validade de 7 dias (igual ao Novo produto).

const AGORA = Date.UTC(2026, 11, 2, 15, 0, 0);

function armazemEmMemoria(): ArmazemTexto & { itens: Map<string, string> } {
  const itens = new Map<string, string>();
  return {
    itens,
    getItem: (k) => itens.get(k) ?? null,
    setItem: (k, v) => void itens.set(k, v),
    removeItem: (k) => void itens.delete(k),
  };
}

const dados: DadosRascunhoPedido = {
  passo: 'pecas',
  passos: ['fornecedor', 'pecas', 'confirmar'],
  fornecedorId: '0b9d6f0e-7c52-4c45-9f43-0d2d9b9a1111',
  fornecedorNome: 'Malhas do Sul',
  linhas: [
    {
      sku_id: '1c9d6f0e-7c52-4c45-9f43-0d2d9b9a2222',
      rotulo: 'Sutiã Renda · M · Preto',
      quantidade: 3,
      custoTexto: '40,00',
      peca: { skuId: '1c9d6f0e-7c52-4c45-9f43-0d2d9b9a2222', codigo: 'P1', nome: 'Sutiã Renda', detalhe: 'M · Preto', estoque: 2 },
    },
    { sku_id: '2c9d6f0e-7c52-4c45-9f43-0d2d9b9a3333', rotulo: 'Calcinha', quantidade: 1, custoTexto: '' },
  ],
};

describe('rascunho do novo pedido de compra', () => {
  it('a chave é por usuário e traz a versão', () => {
    expect(chaveRascunhoPedido('u1')).not.toBe(chaveRascunhoPedido('u2'));
    expect(chaveRascunhoPedido('u1')).toContain('u1');
    expect(chaveRascunhoPedido('u1')).toContain('v1');
    expect(chaveRascunhoPedido('u1')).toContain('rascunho-pedido');
  });

  it('grava e lê de volta fornecedor, itens, quantidades, custos e passo, com a data do salvamento', () => {
    const a = armazemEmMemoria();
    gravarRascunhoPedido(a, 'u1', dados, AGORA);
    const lido = lerRascunhoPedido(a, 'u1', AGORA + 1000);
    expect(lido?.dados).toEqual(dados);
    expect(lido?.salvoEm).toBe(AGORA);
  });

  it('o texto gravado tem o formato {v:1, salvoEm, dados}', () => {
    const a = armazemEmMemoria();
    gravarRascunhoPedido(a, 'u1', dados, AGORA);
    const bruto = JSON.parse(a.itens.get(chaveRascunhoPedido('u1')) as string) as Record<string, unknown>;
    expect(Object.keys(bruto).sort()).toEqual(['dados', 'salvoEm', 'v']);
    expect(bruto.v).toBe(1);
  });

  it('outro usuário não enxerga o rascunho', () => {
    const a = armazemEmMemoria();
    gravarRascunhoPedido(a, 'u1', dados, AGORA);
    expect(lerRascunhoPedido(a, 'u2', AGORA)).toBeNull();
  });

  it('expira em 7 dias: no limite ainda vale, um milissegundo depois não', () => {
    const a = armazemEmMemoria();
    gravarRascunhoPedido(a, 'u1', dados, AGORA);
    expect(VALIDADE_RASCUNHO_PEDIDO_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(lerRascunhoPedido(a, 'u1', AGORA + VALIDADE_RASCUNHO_PEDIDO_MS)).not.toBeNull();
    expect(lerRascunhoPedido(a, 'u1', AGORA + VALIDADE_RASCUNHO_PEDIDO_MS + 1)).toBeNull();
  });

  it('versão diferente é ignorada', () => {
    const a = armazemEmMemoria();
    a.setItem(chaveRascunhoPedido('u1'), JSON.stringify({ v: 2, salvoEm: AGORA, dados }));
    expect(lerRascunhoPedido(a, 'u1', AGORA)).toBeNull();
  });

  it('data de salvamento no futuro é ignorada', () => {
    const a = armazemEmMemoria();
    gravarRascunhoPedido(a, 'u1', dados, AGORA + 5000);
    expect(lerRascunhoPedido(a, 'u1', AGORA)).toBeNull();
  });

  it('rascunho corrompido (JSON quebrado, dados de outro formato, quantidade inválida) é ignorado sem erro', () => {
    const a = armazemEmMemoria();
    const chave = chaveRascunhoPedido('u1');
    a.setItem(chave, '{nao e json');
    expect(lerRascunhoPedido(a, 'u1', AGORA)).toBeNull();
    a.setItem(chave, JSON.stringify({ v: 1, salvoEm: AGORA, dados: { passo: 1 } }));
    expect(lerRascunhoPedido(a, 'u1', AGORA)).toBeNull();
    const ruim = { ...dados, linhas: [{ ...(dados.linhas[0] as object), quantidade: 'três' }] };
    a.setItem(chave, JSON.stringify({ v: 1, salvoEm: AGORA, dados: ruim }));
    expect(lerRascunhoPedido(a, 'u1', AGORA)).toBeNull();
    const fracionada = { ...dados, linhas: [{ ...(dados.linhas[0] as object), quantidade: 1.5 }] };
    a.setItem(chave, JSON.stringify({ v: 1, salvoEm: AGORA, dados: fracionada }));
    expect(lerRascunhoPedido(a, 'u1', AGORA)).toBeNull();
  });

  it('sem armazém (modo privado) nada quebra', () => {
    expect(() => gravarRascunhoPedido(null, 'u1', dados, AGORA)).not.toThrow();
    expect(lerRascunhoPedido(null, 'u1', AGORA)).toBeNull();
    expect(() => apagarRascunhoPedido(null, 'u1')).not.toThrow();
  });

  it('apagar remove só o rascunho daquele usuário', () => {
    const a = armazemEmMemoria();
    gravarRascunhoPedido(a, 'u1', dados, AGORA);
    gravarRascunhoPedido(a, 'u2', dados, AGORA);
    apagarRascunhoPedido(a, 'u1');
    expect(lerRascunhoPedido(a, 'u1', AGORA)).toBeNull();
    expect(lerRascunhoPedido(a, 'u2', AGORA)).not.toBeNull();
  });

  it('só vale guardar quando há fornecedor escolhido ou peça no pedido', () => {
    expect(rascunhoPedidoTemConteudo({ ...dados, fornecedorId: null, fornecedorNome: '', linhas: [] })).toBe(false);
    expect(rascunhoPedidoTemConteudo({ ...dados, linhas: [] })).toBe(true);
    expect(rascunhoPedidoTemConteudo({ ...dados, fornecedorId: null, fornecedorNome: '' })).toBe(true);
  });
});
