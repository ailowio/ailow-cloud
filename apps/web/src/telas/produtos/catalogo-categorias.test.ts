import { describe, expect, it } from 'vitest';
import { categoriasDosProdutos, produtosDaCategoriaAberta } from './catalogo-categorias';

const p = (id: string, categoria_id: string, categoria_nome: string) => ({ id, categoria_id, categoria_nome });

describe('Catálogo de Produtos: categorias a partir dos produtos já filtrados', () => {
  const lista = [p('1', 'c2', 'Sutiã'), p('2', 'c1', 'Calcinha'), p('3', 'c2', 'Sutiã'), p('4', 'c3', 'Body')];

  it('agrupa por categoria, conta os produtos e ordena pelo nome (pt-BR)', () => {
    expect(categoriasDosProdutos(lista)).toEqual([
      { id: 'c3', nome: 'Body', quantos: 1 },
      { id: 'c1', nome: 'Calcinha', quantos: 1 },
      { id: 'c2', nome: 'Sutiã', quantos: 2 },
    ]);
  });

  it('lista vazia não gera categoria', () => {
    expect(categoriasDosProdutos([])).toEqual([]);
  });

  it('devolve só os produtos da categoria aberta, na ordem recebida', () => {
    expect(produtosDaCategoriaAberta(lista, 'c2').map((x) => x.id)).toEqual(['1', '3']);
  });

  it('categoria aberta que não tem mais produtos (filtro/busca mudou) vira lista vazia', () => {
    expect(produtosDaCategoriaAberta(lista, 'zzz')).toEqual([]);
  });
});
