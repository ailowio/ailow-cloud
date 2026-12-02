import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// S17 / B6 / D-G4: o nome do bloco é "Ajuste de estoque"; o texto antigo não volta a nenhuma tela de Produtos.
const antigo = new RegExp(['mexer', 'no', 'estoque'].join(' '), 'i');
const pasta = new URL('./', import.meta.url);
const arquivos = readdirSync(pasta).filter((n) => /\.tsx?$/.test(n) && !n.endsWith('ajuste-de-estoque-texto.test.ts'));

describe('rótulo do bloco de estoque (B6)', () => {
  it('há telas de Produtos para conferir', () => {
    expect(arquivos.length).toBeGreaterThan(5);
  });

  it.each(arquivos)('%s não usa o texto antigo do bloco de estoque', (nome) => {
    expect(readFileSync(new URL(nome, pasta), 'utf8')).not.toMatch(antigo);
  });

  it('a folha do SKU usa "Ajuste de estoque"', () => {
    expect(readFileSync(new URL('SkuFolha.tsx', pasta), 'utf8')).toContain('Ajuste de estoque');
  });
});
