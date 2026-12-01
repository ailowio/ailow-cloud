import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const fonte = readFileSync(new URL('./WizardCatalogo.tsx', import.meta.url), 'utf8');

describe('WizardCatalogo UI (UX voz 17/11)', () => {
  it('categorias e produtos em grade de 2 colunas', () => {
    expect(fonte).toMatch(/SimpleGrid[\s\S]*cols=\{2\}/);
    expect(fonte).toContain('chaveIconeCategoria');
    expect(fonte).toContain('resumoEstoqueProduto');
  });

  it('D-V3: prop opcional embutido renderiza sem Modal; padrão continua modal', () => {
    expect(fonte).toMatch(/embutido\?:\s*boolean/);
    expect(fonte).toMatch(/props\.embutido/);
    expect(fonte).toContain('<Modal ');
  });

  it('carrega TODAS as páginas de produtos (loja com mais de 200 não perde categorias)', () => {
    expect(fonte).toMatch(/todasAsPaginas\(/);
    expect(fonte).toMatch(/props\.api\.produtos\(undefined, depois\)/);
    expect(fonte).not.toMatch(/props\.api\.produtos\(\),/);
  });

  it('Opcao de produto mostra preço e estoque', () => {
    expect(fonte).toContain('Valor');
    expect(fonte).toMatch(/rotuloEstoqueVenda|em estoque/);
  });
});
