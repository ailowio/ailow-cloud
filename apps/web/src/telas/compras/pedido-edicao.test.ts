import { describe, expect, it } from 'vitest';
import type { Produto } from '@ailow/shared';
import { linhaDaPeca, pecaDoPedido, totalDasLinhasCentavos } from './pedido-pecas';
import { mudarCustoLinha, subtotalDaLinhaCentavos, trocarVariacaoLinha, variacoesDoProduto } from './pedido-edicao';

// S31 · D5, D-G10: no "Confira e salve" cada linha é editável. "Mudar a descrição" = trocar a variação (SKU) do MESMO
// produto; quantidade e custo também mudam, e os totais seguem as linhas.
const PRODUTO_ID = '00000000-0000-4000-8000-000000000001';
function produto(): Produto {
  return {
    id: PRODUTO_ID,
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
      { id: '00000000-0000-4000-8000-000000000011', codigo: 'SKU-1', tamanho: 'P', cor: 'Preto', estoque: 2 },
      { id: '00000000-0000-4000-8000-000000000012', codigo: 'SKU-2', tamanho: 'M', cor: 'Nude', estoque: 0, custo_efetivo_centavos: 4500 },
      { id: '00000000-0000-4000-8000-000000000013', codigo: 'SKU-3', tamanho: 'G', cor: 'Nude', estoque: 1 },
    ],
  } as Produto;
}
const outro = { ...produto(), id: '00000000-0000-4000-8000-000000000002', skus: [{ id: 'outro-1', codigo: 'OUT-1', tamanho: 'U', cor: 'Azul', estoque: 1 }] } as Produto;

const p = produto();
const pecaPreto = pecaDoPedido(p, p.skus[0]!);
const pecaNude = pecaDoPedido(p, p.skus[1]!);
const pecaG = pecaDoPedido(p, p.skus[2]!);

describe('variacoesDoProduto', () => {
  it('devolve as peças do produto dono do SKU (todas, inclusive a atual e as sem estoque)', () => {
    const v = variacoesDoProduto([outro, p], pecaPreto.skuId);
    expect(v?.map((x) => x.codigo)).toEqual(['SKU-1', 'SKU-2', 'SKU-3']);
  });
  it('SKU que não está nos produtos carregados não tem variações', () => {
    expect(variacoesDoProduto([outro], pecaPreto.skuId)).toBeNull();
  });
});

describe('trocarVariacaoLinha', () => {
  it('troca o SKU no lugar, mantendo a quantidade e a posição; o custo ainda não editado passa a ser o da nova variação', () => {
    const base = [{ ...linhaDaPeca(pecaPreto), quantidade: 3 }, linhaDaPeca(pecaG)];
    const r = trocarVariacaoLinha(base, pecaPreto.skuId, pecaNude);
    expect(r.map((l) => l.sku_id)).toEqual([pecaNude.skuId, pecaG.skuId]);
    expect(r[0]).toMatchObject({ quantidade: 3, custoTexto: '45,00' });
    expect(r[0]!.rotulo).toContain('SKU-2');
    expect(r[0]!.peca).toEqual(pecaNude);
  });

  it('custo que a pessoa editou é mantido na troca', () => {
    const base = [{ ...linhaDaPeca(pecaPreto), custoTexto: '33,30' }];
    expect(trocarVariacaoLinha(base, pecaPreto.skuId, pecaNude)[0]).toMatchObject({ sku_id: pecaNude.skuId, custoTexto: '33,30' });
  });

  it('trocar para uma variação que já está em outra linha SOMA a quantidade nela (mantém o custo dela) e some com a linha trocada', () => {
    const base = [{ ...linhaDaPeca(pecaPreto), quantidade: 2 }, { ...linhaDaPeca(pecaNude), quantidade: 4, custoTexto: '47,00' }];
    const r = trocarVariacaoLinha(base, pecaPreto.skuId, pecaNude);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ sku_id: pecaNude.skuId, quantidade: 6, custoTexto: '47,00' });
  });

  it('a soma respeita o teto de 999', () => {
    const base = [{ ...linhaDaPeca(pecaPreto), quantidade: 500 }, { ...linhaDaPeca(pecaNude), quantidade: 900 }];
    expect(trocarVariacaoLinha(base, pecaPreto.skuId, pecaNude)[0]!.quantidade).toBe(999);
  });

  it('trocar pela mesma variação, ou linha inexistente, não muda nada', () => {
    const base = [linhaDaPeca(pecaPreto)];
    expect(trocarVariacaoLinha(base, pecaPreto.skuId, pecaPreto)).toEqual(base);
    expect(trocarVariacaoLinha(base, 'nao-existe', pecaNude)).toEqual(base);
  });
});

describe('custo e subtotal por linha', () => {
  it('mudarCustoLinha grava o texto em reais (null limpa) só na linha pedida', () => {
    const base = [linhaDaPeca(pecaPreto), linhaDaPeca(pecaG)];
    const r = mudarCustoLinha(base, pecaPreto.skuId, 5075);
    expect(r[0]!.custoTexto).toBe('50,75');
    expect(r[1]!.custoTexto).toBe('40,00');
    expect(mudarCustoLinha(base, pecaPreto.skuId, null)[0]!.custoTexto).toBe('');
  });

  it('subtotal = quantidade × custo; o total geral é a soma dos subtotais e recalcula', () => {
    let linhas = [{ ...linhaDaPeca(pecaPreto), quantidade: 3 }, { ...linhaDaPeca(pecaG), custoTexto: '' }];
    expect(subtotalDaLinhaCentavos(linhas[0]!)).toBe(12000);
    expect(subtotalDaLinhaCentavos(linhas[1]!)).toBe(0);
    linhas = mudarCustoLinha(linhas, pecaG.skuId, 2550);
    linhas = trocarVariacaoLinha(linhas, pecaPreto.skuId, pecaNude); // 3 × 45,00
    expect(totalDasLinhasCentavos(linhas)).toBe(13500 + 2550);
  });
});
