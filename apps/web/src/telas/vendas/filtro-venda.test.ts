import { describe, expect, it } from 'vitest';
import type { Produto } from '@ailow/shared';
import { filtrarProdutosDaVenda } from './filtro-venda';

function produto(id: string, categoria_id: string, cores: string[]): Produto {
  return {
    id,
    nome: `P ${id}`,
    categoria_id,
    categoria_nome: `Cat ${categoria_id}`,
    skus: cores.map((cor, i) => ({ id: `${id}-${i}`, cor, tamanho: 'M' })),
  } as unknown as Produto;
}

const A = produto('ax', 'a', ['Preto', 'Rosa']);
const B = produto('by', 'b', ['rosa']);
const C = produto('cz', 'c', ['Azul']);

describe('filtrarProdutosDaVenda (SU1: filtros da Nova venda)', () => {
  it('sem filtro devolve os mesmos produtos', () => {
    expect(filtrarProdutosDaVenda([A, B, C], {})).toEqual([A, B, C]);
  });

  it('categoria deixa só os produtos dela', () => {
    expect(filtrarProdutosDaVenda([A, B, C], { categoria: { id: 'b', nome: 'Cat b' } }).map((p) => p.id)).toEqual(['by']);
  });

  it('cor deixa só os produtos que a têm e, neles, só as peças dessa cor (sem diferenciar maiúscula/acento)', () => {
    const r = filtrarProdutosDaVenda([A, B, C], { cor: 'Rosa' });
    expect(r.map((p) => p.id)).toEqual(['ax', 'by']);
    expect(r[0]?.skus.map((s) => s.cor)).toEqual(['Rosa']);
    expect(r[1]?.skus.map((s) => s.cor)).toEqual(['rosa']);
  });

  it('categoria e cor juntas', () => {
    const r = filtrarProdutosDaVenda([A, B, C], { categoria: { id: 'a', nome: 'Cat a' }, cor: 'Rosa' });
    expect(r.map((p) => p.id)).toEqual(['ax']);
  });

  it('cor que ninguém tem devolve lista vazia', () => {
    expect(filtrarProdutosDaVenda([A, B, C], { cor: 'Verde' })).toEqual([]);
  });
});
