import type { Produto } from '@ailow/shared';
import { centavosParaTexto, reaisParaCentavos } from '../../lib/dinheiro';
import { caracteristicasDoSku } from '../vendas/carrinho';
import type { PecaDoCard } from '../vendas/CartaoPecaVenda';
import type { LinhaPedido } from './pedido-passos';

// S29 · D2/D3/A7: o carrinho do pedido de compra usa as mesmas peças da venda (Catálogo, Lista, card, barra), com
// duas diferenças de regra: o valor mostrado é o CUSTO e não existe teto de estoque (comprar é repor).

/** Teto de unidades por linha (o mesmo do campo de quantidade que o passo tinha antes). */
export const QUANTIDADE_MAXIMA = 999;

type SkuDoProduto = Produto['skus'][number];

/** Custo da variação (próprio, senão o do produto); ausente para o Vendedor, a quem a API não manda custo (RF-PRO-07). */
export function custoDoSku(produto: Produto, sku: SkuDoProduto): number | undefined {
  return sku.custo_efetivo_centavos ?? produto.custo_centavos;
}

/** A peça como o card da venda a entende: no campo de valor vai o custo; o estoque é o real (zero aparece "Zerado"). */
export function pecaDoPedido(produto: Produto, sku: SkuDoProduto): PecaDoCard {
  return {
    skuId: sku.id,
    codigo: sku.codigo,
    nome: produto.nome,
    detalhe: sku.eixos?.length ? sku.eixos.map((e) => e.valor).join(' · ') : `${sku.tamanho} · ${sku.cor}`,
    caracteristicas: caracteristicasDoSku(sku),
    precoCentavos: custoDoSku(produto, sku),
    estoque: sku.estoque,
    estoqueMinimo: sku.estoque_minimo,
  };
}

/**
 * O assistente do Catálogo da venda só mostra variação COM estoque. Para comprar não vale: o produto zerado é o que
 * se quer repor. Esta cópia trata todas as variações como escolhíveis só para navegar categoria > produto > eixos; o
 * estoque que o card mostra sempre vem do original.
 */
export function produtoSelecionavel(produto: Produto): Produto {
  return { ...produto, skus: produto.skus.map((s) => (s.estoque > 0 ? s : { ...s, estoque: 1 })) };
}

/** Linha nova do pedido: 1 unidade, custo da peça como texto em reais (vazio se a API não mandou custo). */
export function linhaDaPeca(peca: PecaDoCard): LinhaPedido {
  return {
    sku_id: peca.skuId,
    rotulo: `${peca.nome} · ${peca.detalhe} · ${peca.codigo}`,
    quantidade: 1,
    custoTexto: peca.precoCentavos !== undefined ? centavosParaTexto(peca.precoCentavos) : '',
    peca,
  };
}

/** Tocar na peça: soma 1 na linha que já existe (mantendo o custo digitado) ou cria a linha no fim. */
export function acrescentarLinha(linhas: readonly LinhaPedido[], peca: PecaDoCard): LinhaPedido[] {
  const i = linhas.findIndex((l) => l.sku_id === peca.skuId);
  if (i < 0) return [...linhas, linhaDaPeca(peca)];
  return mudarQuantidadeLinha(linhas, peca.skuId, 1);
}

/** Stepper: soma `delta`; em 0 ou menos a linha sai; no teto fica como está. */
export function mudarQuantidadeLinha(linhas: readonly LinhaPedido[], skuId: string, delta: number): LinhaPedido[] {
  const i = linhas.findIndex((l) => l.sku_id === skuId);
  if (i < 0) return [...linhas];
  const atual = linhas[i] as LinhaPedido;
  const qtd = Math.min(QUANTIDADE_MAXIMA, atual.quantidade + delta);
  if (qtd <= 0) return linhas.filter((l) => l.sku_id !== skuId);
  const copia = linhas.slice();
  copia[i] = { ...atual, quantidade: qtd };
  return copia;
}

/** Unidades no carrinho (o número da barra). */
export function quantidadeDeItens(linhas: readonly LinhaPedido[]): number {
  return linhas.reduce((s, l) => s + (Number.isInteger(l.quantidade) ? l.quantidade : 0), 0);
}

/** Total da barra: Σ quantidade × custo, em centavos inteiros (RN-01); custo vazio ou inválido conta 0. */
export function totalDasLinhasCentavos(linhas: readonly LinhaPedido[]): number {
  return linhas.reduce((s, l) => s + (Number.isInteger(l.quantidade) ? l.quantidade : 0) * (reaisParaCentavos(l.custoTexto) ?? 0), 0);
}
