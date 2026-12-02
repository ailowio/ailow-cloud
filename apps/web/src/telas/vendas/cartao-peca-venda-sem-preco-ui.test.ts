import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const cartao = readFileSync(new URL('./CartaoPecaVenda.tsx', import.meta.url), 'utf8');

describe('CartaoPecaVenda com preço opcional (S16a, D-G16)', () => {
  it('precoCentavos é opcional no tipo PecaDoCard', () => {
    expect(cartao).toMatch(/precoCentavos\?:\s*number/);
    expect(cartao).not.toMatch(/precoCentavos:\s*number/);
  });

  it('o valor monetário só é renderizado quando há preço (sem "R$ 0,00" falso)', () => {
    expect(cartao).toMatch(/const\s+temPreco\s*=\s*peca\.precoCentavos\s*!==\s*undefined/);
    // um único <Valor> no card, dentro da guarda temPreco
    expect(cartao.match(/<Valor\b/g)?.length).toBe(1);
    expect(cartao).toMatch(/preco\s*!==\s*undefined\s*&&\s*\(\s*<Text[^>]*>\s*<Valor centavos=\{preco\}/);
    expect(cartao).not.toContain('R$');
  });

  it('sem preço e sem item no carrinho a coluna direita some; o texto ocupa a largura toda', () => {
    expect(cartao).toMatch(/\(temPreco\s*\|\|\s*qtdNoCarrinho\s*>\s*0\)\s*&&/);
    expect(cartao).toMatch(/minWidth:\s*0,\s*flex:\s*1/);
  });

  it('com preço o layout da venda segue igual: preço acima do stepper na Stack à direita', () => {
    expect(cartao).toMatch(/align="flex-end"[\s\S]*<Valor[\s\S]*data-stepper-qtd/);
    expect(cartao).toContain('data-toque="peca"');
  });
});
