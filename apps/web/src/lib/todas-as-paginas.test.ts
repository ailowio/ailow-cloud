import { describe, expect, it, vi } from 'vitest';
import { todasAsPaginas } from './todas-as-paginas';

// Simula a API paginada por cursor (ADR 016): 200 por página, `proximo` = null na última.
function servidor(total: number, porPagina = 200) {
  const itens = Array.from({ length: total }, (_, i) => i + 1);
  return vi.fn(async (depois?: string) => {
    const inicio = depois ? Number(depois) : 0;
    const fatia = itens.slice(inicio, inicio + porPagina);
    const fim = inicio + porPagina;
    return { itens: fatia, proximo: fim < total ? String(fim) : null };
  });
}

describe('todasAsPaginas (catálogo da venda com mais de 200 produtos)', () => {
  it('uma página só: 1 chamada, sem cursor', async () => {
    const buscar = servidor(50);
    const r = await todasAsPaginas(buscar);
    expect(r.itens).toHaveLength(50);
    expect(r.cortado).toBe(false);
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(buscar).toHaveBeenCalledWith(undefined);
  });

  it('segue o cursor até o fim: 450 itens em 3 páginas, na ordem, sem repetir', async () => {
    const buscar = servidor(450);
    const r = await todasAsPaginas(buscar);
    expect(r.itens).toHaveLength(450);
    expect(r.itens[0]).toBe(1);
    expect(r.itens[449]).toBe(450);
    expect(new Set(r.itens).size).toBe(450);
    expect(buscar.mock.calls.map((c) => c[0])).toEqual([undefined, '200', '400']);
    expect(r.cortado).toBe(false);
  });

  it('para no teto de páginas e avisa que cortou', async () => {
    const buscar = servidor(5000);
    const r = await todasAsPaginas(buscar, 3);
    expect(buscar).toHaveBeenCalledTimes(3);
    expect(r.itens).toHaveLength(600);
    expect(r.cortado).toBe(true);
  });

  it('erro numa página propaga (a tela mostra o estado de erro)', async () => {
    const buscar = vi.fn(async (depois?: string) => {
      if (depois) throw new Error('rede');
      return { itens: [1], proximo: '1' };
    });
    await expect(todasAsPaginas(buscar)).rejects.toThrow('rede');
  });
});
