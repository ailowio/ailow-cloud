import type { Produto } from '@ailow/shared';
import { centavosParaTexto, reaisParaCentavos } from '../../lib/dinheiro';
import type { PecaDoCard } from '../vendas/CartaoPecaVenda';
import type { LinhaPedido } from './pedido-passos';
import { QUANTIDADE_MAXIMA, linhaDaPeca, pecaDoPedido } from './pedido-pecas';

// S31 · D5, D-G10: regras puras da lista editável do "Confira e salve". "Mudar a descrição" = trocar a variação (SKU)
// do MESMO produto; quantidade (stepper de pedido-pecas) e custo também mudam.

/** Todas as variações do produto dono do SKU (inclusive a atual e as sem estoque: comprar é repor); null se o produto não está carregado. */
export function variacoesDoProduto(produtos: readonly Produto[], skuId: string): PecaDoCard[] | null {
  const dono = produtos.find((p) => p.skus.some((s) => s.id === skuId));
  return dono ? dono.skus.map((s) => pecaDoPedido(dono, s)) : null;
}

/**
 * Troca a variação de uma linha. Se a nova variação já está em OUTRA linha, a quantidade da linha trocada soma nela
 * (com o custo e a posição dessa linha; teto de 999) e a linha trocada some. Senão a troca é no lugar, com a mesma
 * quantidade: o custo que a pessoa digitou fica; se ela não tinha mexido, vira o custo da nova variação.
 */
export function trocarVariacaoLinha(linhas: readonly LinhaPedido[], skuIdAtual: string, nova: PecaDoCard): LinhaPedido[] {
  const i = linhas.findIndex((l) => l.sku_id === skuIdAtual);
  if (i < 0 || nova.skuId === skuIdAtual) return [...linhas];
  const atual = linhas[i] as LinhaPedido;
  const j = linhas.findIndex((l) => l.sku_id === nova.skuId);
  if (j >= 0) {
    const alvo = linhas[j] as LinhaPedido;
    const somada: LinhaPedido = { ...alvo, quantidade: Math.min(QUANTIDADE_MAXIMA, alvo.quantidade + atual.quantidade) };
    return linhas.flatMap((l, k) => (k === i ? [] : k === j ? [somada] : [l]));
  }
  const custoOriginal = atual.peca?.precoCentavos;
  const editado = custoOriginal !== undefined ? reaisParaCentavos(atual.custoTexto) !== custoOriginal : atual.custoTexto.trim() !== '';
  const trocada: LinhaPedido = { ...linhaDaPeca(nova), quantidade: atual.quantidade, custoTexto: editado ? atual.custoTexto : linhaDaPeca(nova).custoTexto };
  return linhas.map((l, k) => (k === i ? trocada : l));
}

/** Custo da linha vindo do campo de dinheiro (centavos inteiros, RN-01); null limpa o campo. */
export function mudarCustoLinha(linhas: readonly LinhaPedido[], skuId: string, centavos: number | null): LinhaPedido[] {
  const custoTexto = centavos === null ? '' : centavosParaTexto(centavos);
  return linhas.map((l) => (l.sku_id === skuId ? { ...l, custoTexto } : l));
}

/** Quantidade × custo da linha, em centavos; custo vazio ou inválido conta 0. */
export function subtotalDaLinhaCentavos(l: LinhaPedido): number {
  return (Number.isInteger(l.quantidade) ? l.quantidade : 0) * (reaisParaCentavos(l.custoTexto) ?? 0);
}
