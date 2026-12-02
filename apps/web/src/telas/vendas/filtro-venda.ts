import { chaveCor, type Produto } from '@ailow/shared';
import { type FiltrosProdutos, quantosFiltros } from '../produtos/filtros-produtos';

/**
 * SU1: aplica na Nova venda os mesmos filtros de Produtos (categoria e cor exata, D-A7). A categoria casa pelo id; a cor
 * deixa só os produtos que a têm e, dentro deles, só as peças dessa cor (a venda trabalha por peça).
 */
export function filtrarProdutosDaVenda(produtos: readonly Produto[], filtros: FiltrosProdutos): Produto[] {
  if (quantosFiltros(filtros) === 0) return [...produtos];
  const chave = filtros.cor ? chaveCor(filtros.cor) : null;
  const saida: Produto[] = [];
  for (const p of produtos) {
    if (filtros.categoria && p.categoria_id !== filtros.categoria.id) continue;
    if (chave === null) {
      saida.push(p);
      continue;
    }
    const skus = p.skus.filter((s) => chaveCor(s.cor) === chave);
    if (skus.length > 0) saida.push({ ...p, skus });
  }
  return saida;
}
