import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ROTA_ABAIXO_DO_MINIMO, abaDaConsulta } from './rotulos';

const fonte = (arq: string) => readFileSync(new URL(arq, import.meta.url), 'utf8');

describe('atalho "Abaixo do mínimo" (PR06, D-P5)', () => {
  it('a consulta ?estoque=baixo abre a aba Abaixo do mínimo; qualquer outra abre Todos', () => {
    expect(abaDaConsulta('?estoque=baixo')).toBe('baixo');
    expect(abaDaConsulta('estoque=baixo')).toBe('baixo');
    expect(abaDaConsulta('')).toBe('todos');
    expect(abaDaConsulta('?estoque=outro')).toBe('todos');
    expect(abaDaConsulta('?q=baixo')).toBe('todos');
  });

  it('a rota do atalho é /produtos com a consulta que a tela de Produtos entende', () => {
    expect(ROTA_ABAIXO_DO_MINIMO).toBe('/produtos?estoque=baixo');
    expect(abaDaConsulta(ROTA_ABAIXO_DO_MINIMO.split('?')[1]!)).toBe('baixo');
  });

  it('Produtos lê a consulta na montagem; a Início navega para a rota do atalho', () => {
    expect(fonte('./Produtos.tsx')).toMatch(/abaDaConsulta\(/);
    expect(fonte('../Inicio.tsx')).toMatch(/aoVerAbaixoDoMinimo/);
    expect(fonte('../Inicio.tsx')).toMatch(/aria-expanded/);
    expect(fonte('../../App.tsx')).toContain('ROTA_ABAIXO_DO_MINIMO');
  });
});
