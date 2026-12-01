import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const indice = readFileSync(new URL('../../componentes/index.tsx', import.meta.url), 'utf8');
const refazer = readFileSync(new URL('./refazer.ts', import.meta.url), 'utf8');
// Só a função Carrinho: do `export function Carrinho` até a próxima função exportada (Etapas).
const carrinho = indice.slice(indice.indexOf('export function Carrinho'), indice.indexOf('export function Etapas'));

describe('Carrinho com características (VN-A5 / D-V5)', () => {
  it('ItemCarrinho aceita características estruturadas opcionais', () => {
    expect(indice).toMatch(/caracteristicas\?:\s*\{\s*rotulo:\s*string;\s*valor:\s*string\s*\}\[\]/);
  });

  it('cada item mostra "Rótulo:" dimmed e o valor em destaque (fw 600), um por característica', () => {
    expect(carrinho).toContain('i.caracteristicas');
    expect(carrinho).toContain('data-caracteristica');
    expect(carrinho).toMatch(/\{c\.rotulo\}:/);
    expect(carrinho).toMatch(/c="dimmed"/);
    expect(carrinho).toMatch(/fw=\{600\}[^>]*>\{c\.valor\}/);
  });

  it('sem características cai no detalhe de antes', () => {
    expect(carrinho).toMatch(/i\.caracteristicas\?\.length/);
    expect(carrinho).toContain('{i.detalhe}');
  });

  it('o carrinho do "Refazer venda" também leva as características da peça', () => {
    expect(refazer).toContain('caracteristicasDoSku(s)');
  });
});
