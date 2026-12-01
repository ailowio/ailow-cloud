import { describe, expect, it } from 'vitest';
import { MAX_CARACTERISTICAS, somarCaracteristica } from './ficha-categoria';

// PR13: acrescentar uma característica (renda, bojo) à ficha da categoria, dentro do assistente.
// Os limites espelham packages/shared/src/configuracoes.ts (1-40 caracteres, no máximo 20, sem repetidos).
describe('somarCaracteristica', () => {
  it('soma ao fim da ficha e apara os espaços', () => {
    expect(somarCaracteristica([], '  Bojo ')).toEqual({ ok: true, atributos: ['Bojo'] });
    expect(somarCaracteristica(['Renda'], 'Bojo')).toEqual({ ok: true, atributos: ['Renda', 'Bojo'] });
  });

  it('recusa vazio e só espaços', () => {
    expect(somarCaracteristica([], '')).toMatchObject({ ok: false });
    expect(somarCaracteristica([], '   ')).toMatchObject({ ok: false });
  });

  it('recusa repetido sem diferenciar maiúsculas', () => {
    expect(somarCaracteristica(['Bojo'], 'bojo')).toMatchObject({ ok: false });
  });

  it('aceita 40 caracteres e recusa 41', () => {
    expect(somarCaracteristica([], 'a'.repeat(40))).toMatchObject({ ok: true });
    expect(somarCaracteristica([], 'a'.repeat(41))).toMatchObject({ ok: false });
  });

  it('recusa a 21ª característica', () => {
    const vinte = Array.from({ length: MAX_CARACTERISTICAS }, (_, i) => `c${i}`);
    expect(MAX_CARACTERISTICAS).toBe(20);
    expect(somarCaracteristica(vinte, 'outra')).toMatchObject({ ok: false });
    expect(somarCaracteristica(vinte.slice(1), 'outra')).toMatchObject({ ok: true });
  });
});
