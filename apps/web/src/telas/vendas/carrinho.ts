// Carrinho da venda (RF-VEN-03/04). A peça só entra se houver estoque; ler de novo soma 1. Sem item avulso.

import type { SkuEixoValor } from '@ailow/shared';

export const MENSAGEM_SEM_ESTOQUE = 'Peça sem estoque — chame o Dono';

/** Característica da peça com rótulo explícito ("Tamanho: M"); o rótulo é o nome do eixo (D-V2/D-V5). */
export interface Caracteristica {
  rotulo: string;
  valor: string;
}

/** Eixos do SKU (ordem da categoria) viram características; sem eixos, Tamanho e Cor. */
export function caracteristicasDoSku(sku: {
  tamanho: string;
  cor: string;
  eixos?: readonly SkuEixoValor[];
}): Caracteristica[] {
  if (sku.eixos?.length) return sku.eixos.map((e) => ({ rotulo: e.nome, valor: e.valor }));
  return [
    { rotulo: 'Tamanho', valor: sku.tamanho },
    { rotulo: 'Cor', valor: sku.cor },
  ];
}

export interface ItemVenda {
  skuId: string;
  codigo: string;
  nome: string;
  detalhe: string;
  /** Características estruturadas (VN-A2); o carrinho visual passa a usá-las na VN-A5. */
  caracteristicas?: Caracteristica[];
  precoCentavos: number;
  estoque: number;
  /** Presente para o Dono (RF-PRO-07); ausente para o Vendedor. */
  estoqueMinimo?: number;
  qtd: number;
}

export interface PassoCarrinho {
  itens: ItemVenda[];
  aviso: string | null;
}

export function subtotalCentavos(itens: ItemVenda[]): number {
  return itens.reduce((s, i) => s + i.precoCentavos * i.qtd, 0);
}

/** Quantidade total de peças no carrinho (soma das qtds), para o badge da barra. */
export function quantidadeItens(itens: readonly ItemVenda[]): number {
  return itens.reduce((s, i) => s + i.qtd, 0);
}

export function acrescentar(itens: ItemVenda[], peca: Omit<ItemVenda, 'qtd'>): PassoCarrinho {
  const i = itens.findIndex((item) => item.skuId === peca.skuId);
  if (i < 0) {
    if (peca.estoque < 1) return { itens, aviso: MENSAGEM_SEM_ESTOQUE };
    return { itens: [...itens, { ...peca, qtd: 1 }], aviso: null };
  }
  const atual = itens[i] as ItemVenda;
  if (atual.qtd + 1 > atual.estoque) return { itens, aviso: MENSAGEM_SEM_ESTOQUE };
  const copia = itens.slice();
  copia[i] = { ...atual, qtd: atual.qtd + 1 };
  return { itens: copia, aviso: null };
}

export function mudarQuantidade(itens: ItemVenda[], codigo: string, delta: number): PassoCarrinho {
  const i = itens.findIndex((item) => item.codigo === codigo);
  if (i < 0) return { itens, aviso: null };
  const atual = itens[i] as ItemVenda;
  const qtd = atual.qtd + delta;
  if (qtd <= 0) return { itens: itens.filter((item) => item.codigo !== codigo), aviso: null };
  if (qtd > atual.estoque) return { itens, aviso: MENSAGEM_SEM_ESTOQUE };
  const copia = itens.slice();
  copia[i] = { ...atual, qtd };
  return { itens: copia, aviso: null };
}
