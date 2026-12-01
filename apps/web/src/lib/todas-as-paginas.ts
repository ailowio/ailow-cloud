/**
 * Busca TODAS as páginas de uma lista paginada por cursor (ADR 016: `depois` = o `proximo` da página anterior;
 * `proximo` = null na última). Usado onde a tela precisa da lista inteira (ex.: catálogo da venda, que monta as
 * categorias a partir dos produtos com estoque — só a 1ª página escondia categorias numa loja com mais de 200 produtos).
 * O teto de páginas evita laço sem fim; `cortado` diz se parou por ele.
 */
export async function todasAsPaginas<T>(
  buscar: (depois?: string) => Promise<{ itens: T[]; proximo: string | null }>,
  maxPaginas = 10,
): Promise<{ itens: T[]; cortado: boolean }> {
  const itens: T[] = [];
  let depois: string | undefined;
  for (let pagina = 0; pagina < maxPaginas; pagina++) {
    const r = await buscar(depois);
    itens.push(...r.itens);
    if (!r.proximo) return { itens, cortado: false };
    depois = r.proximo;
  }
  return { itens, cortado: true };
}
