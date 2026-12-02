import { describe, expect, it } from 'vitest';
import type { Produto } from '@ailow/shared';
import {
  acrescentarLinha,
  custoDoSku,
  linhaDaPeca,
  mudarQuantidadeLinha,
  pecaDoPedido,
  produtoSelecionavel,
  quantidadeDeItens,
  totalDasLinhasCentavos,
} from './pedido-pecas';

// S29 · D2/D3/A7: o carrinho do pedido de compra segue o da venda (toque soma 1; "−" até 0 tira a linha), mas sem o
// teto de estoque (comprar é repor) e com CUSTO no lugar do preço.
function produto(parcial: Partial<Produto> = {}): Produto {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    numero: 1,
    nome: 'Sutiã Renda',
    categoria_id: '00000000-0000-4000-8000-0000000000aa',
    categoria_nome: 'Sutiãs',
    porte: null,
    atributos: [],
    preco_centavos: 9900,
    ativo: true,
    custo_centavos: 4000,
    skus: [
      { id: '00000000-0000-4000-8000-000000000011', codigo: 'SKU-1', tamanho: 'P', cor: 'Rosa', estoque: 0, estoque_minimo: 2 },
      { id: '00000000-0000-4000-8000-000000000012', codigo: 'SKU-2', tamanho: 'M', cor: 'Azul', estoque: 3, custo_efetivo_centavos: 4500 },
    ],
    ...parcial,
  } as Produto;
}

describe('custoDoSku', () => {
  it('usa o custo efetivo da variação; sem ele, o do produto; sem nenhum (Vendedor), nada', () => {
    const p = produto();
    expect(custoDoSku(p, p.skus[1]!)).toBe(4500);
    expect(custoDoSku(p, p.skus[0]!)).toBe(4000);
    const semCusto = produto({ custo_centavos: undefined });
    expect(custoDoSku(semCusto, semCusto.skus[0]!)).toBeUndefined();
  });
});

describe('pecaDoPedido', () => {
  it('põe o custo no campo de valor do card e mantém o estoque real (inclusive zero)', () => {
    const p = produto();
    const peca = pecaDoPedido(p, p.skus[0]!);
    expect(peca).toMatchObject({
      skuId: p.skus[0]!.id,
      codigo: 'SKU-1',
      nome: 'Sutiã Renda',
      precoCentavos: 4000,
      estoque: 0,
      estoqueMinimo: 2,
    });
    expect(peca.caracteristicas).toEqual([
      { rotulo: 'Tamanho', valor: 'P' },
      { rotulo: 'Cor', valor: 'Rosa' },
    ]);
  });
});

describe('produtoSelecionavel', () => {
  it('trata variação sem estoque como escolhível, sem mexer no original', () => {
    const p = produto();
    const sel = produtoSelecionavel(p);
    expect(sel.skus.every((s) => s.estoque > 0)).toBe(true);
    expect(sel.skus[1]!.estoque).toBe(3);
    expect(p.skus[0]!.estoque).toBe(0);
  });
});

describe('carrinho do pedido', () => {
  const p = produto();
  const a = linhaDaPeca(pecaDoPedido(p, p.skus[0]!));
  const b = linhaDaPeca(pecaDoPedido(p, p.skus[1]!));

  it('a linha nasce com 1 unidade e o custo como texto em reais', () => {
    expect(a).toMatchObject({ sku_id: p.skus[0]!.id, quantidade: 1, custoTexto: '40,00' });
    expect(a.rotulo).toContain('Sutiã Renda');
    expect(a.rotulo).toContain('SKU-1');
  });

  it('acrescentar a mesma peça soma 1 na mesma linha; peça nova entra no fim', () => {
    const um = acrescentarLinha([], a.peca!);
    expect(um).toHaveLength(1);
    const dois = acrescentarLinha(um, a.peca!);
    expect(dois).toHaveLength(1);
    expect(dois[0]!.quantidade).toBe(2);
    const tres = acrescentarLinha(dois, b.peca!);
    expect(tres.map((l) => l.sku_id)).toEqual([a.sku_id, b.sku_id]);
  });

  it('acrescentar preserva o custo que a pessoa já digitou na linha', () => {
    const editada = [{ ...a, custoTexto: '33,30' }];
    expect(acrescentarLinha(editada, a.peca!)[0]).toMatchObject({ quantidade: 2, custoTexto: '33,30' });
  });

  it('o teto é 999 por linha (o mesmo do campo antigo)', () => {
    const cheia = [{ ...a, quantidade: 999 }];
    expect(acrescentarLinha(cheia, a.peca!)[0]!.quantidade).toBe(999);
    expect(mudarQuantidadeLinha(cheia, a.sku_id, 1)[0]!.quantidade).toBe(999);
  });

  it('mudar a quantidade soma o delta e tira a linha em 0; sku desconhecido não muda nada', () => {
    const base = [{ ...a, quantidade: 2 }, b];
    expect(mudarQuantidadeLinha(base, a.sku_id, 1)[0]!.quantidade).toBe(3);
    expect(mudarQuantidadeLinha(base, a.sku_id, -1)[0]!.quantidade).toBe(1);
    expect(mudarQuantidadeLinha(mudarQuantidadeLinha(base, b.sku_id, -1), a.sku_id, 0)).toHaveLength(1);
    expect(mudarQuantidadeLinha(base, 'nao-existe', 1)).toEqual(base);
  });

  it('total = soma de qtd × custo; custo vazio ou inválido conta 0', () => {
    const linhas = [
      { ...a, quantidade: 3 }, // 3 × 40,00
      { ...b, quantidade: 1, custoTexto: '25,50' },
      { ...b, sku_id: 'x', quantidade: 5, custoTexto: '' },
    ];
    expect(totalDasLinhasCentavos(linhas)).toBe(12000 + 2550);
    expect(quantidadeDeItens(linhas)).toBe(9);
    expect(totalDasLinhasCentavos([])).toBe(0);
  });
});
