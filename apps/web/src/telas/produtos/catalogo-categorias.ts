/** Peças puras da visão Catálogo de Produtos (PR09): categorias e produtos a partir da lista já filtrada. */
interface ComCategoria {
  categoria_id: string;
  categoria_nome: string;
}

export interface CategoriaDoCatalogo {
  id: string;
  nome: string;
  quantos: number;
}

/** Categorias presentes nos produtos recebidos (já com busca e filtros), por nome, com a contagem de produtos. */
export function categoriasDosProdutos(produtos: readonly ComCategoria[]): CategoriaDoCatalogo[] {
  const por = new Map<string, CategoriaDoCatalogo>();
  for (const p of produtos) {
    const c = por.get(p.categoria_id);
    if (c) c.quantos += 1;
    else por.set(p.categoria_id, { id: p.categoria_id, nome: p.categoria_nome, quantos: 1 });
  }
  return [...por.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Produtos da categoria aberta, na ordem recebida; categoria sem produtos (filtro mudou) = vazio. */
export function produtosDaCategoriaAberta<T extends ComCategoria>(produtos: readonly T[], categoriaId: string): T[] {
  return produtos.filter((p) => p.categoria_id === categoriaId);
}
