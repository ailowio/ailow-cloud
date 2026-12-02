import { describe, expect, it } from 'vitest';
import { dividirEmParcelas } from './parcelas.js';

describe('dividirEmParcelas (S19 · A6/C6)', () => {
  it('exemplos do Pedro', () => {
    expect(dividirEmParcelas(10000, 1)).toEqual([10000]);
    expect(dividirEmParcelas(10000, 2)).toEqual([5000, 5000]);
    expect(dividirEmParcelas(10000, 3)).toEqual([3333, 3333, 3334]);
    expect(dividirEmParcelas(9600, 2)).toEqual([4800, 4800]);
  });

  it('soma = total, partes >= 0, só a última difere e por no máximo n-1 centavos', () => {
    for (let n = 1; n <= 12; n++) {
      for (const total of [0, 1, 99, 10001, 99999]) {
        const p = dividirEmParcelas(total, n);
        expect(p).toHaveLength(n);
        expect(p.reduce((s, v) => s + v, 0)).toBe(total);
        expect(p.every((v) => Number.isInteger(v) && v >= 0)).toBe(true);
        const base = p[0]!;
        expect(p.slice(0, -1).every((v) => v === base)).toBe(true);
        const ultima = p[n - 1]!;
        expect(ultima).toBeGreaterThanOrEqual(base);
        expect(ultima - base).toBeLessThanOrEqual(n - 1);
      }
    }
  });

  it('entrada inválida dá erro claro', () => {
    expect(() => dividirEmParcelas(100, 0)).toThrow(/n/);
    expect(() => dividirEmParcelas(100, 1.5)).toThrow(/n/);
    expect(() => dividirEmParcelas(-1, 2)).toThrow(/total/);
    expect(() => dividirEmParcelas(10.5, 2)).toThrow(/total/);
    expect(() => dividirEmParcelas(Number.NaN, 2)).toThrow(/total/);
  });
});
