import { describe, expect, it } from 'vitest';
import { caracteristicasDoItem, cssDaPagina, dataHoraDaVenda, rotuloDoFormato } from './impressao';

// VP-C3 / D-V10: partes puras da impressão do comprovante (A4 e térmica 80 mm).
describe('impressão do comprovante', () => {
  it('item mostra "Tamanho: M · Cor: Azul" com rótulos explícitos (D-V5)', () => {
    expect(caracteristicasDoItem({ tamanho: 'M', cor: 'Azul' })).toBe('Tamanho: M · Cor: Azul');
  });

  it('A4 = página A4 com margem de 15 mm', () => {
    const css = cssDaPagina('a4');
    expect(css).toContain('@page');
    expect(css).toContain('size: A4');
    expect(css).toContain('margin: 15mm');
  });

  it('térmica = 80 mm de largura, altura automática e margem de 3 mm', () => {
    const css = cssDaPagina('termica');
    expect(css).toContain('size: 80mm auto');
    expect(css).toContain('margin: 3mm');
  });

  it('térmica com altura medida vira "80mm <altura>mm" (o Chromium não entende "auto")', () => {
    expect(cssDaPagina('termica', 140)).toContain('size: 80mm 140mm');
  });

  it('data e hora no fuso de São Paulo, não no UTC (venda das 22h30 de 01/12 não vira 02/12)', () => {
    expect(dataHoraDaVenda('2026-12-02T01:30:00.000Z')).toBe('01/12/2026 às 22:30');
  });

  it('rótulos dos formatos', () => {
    expect(rotuloDoFormato('a4')).toBe('A4 (folha inteira)');
    expect(rotuloDoFormato('termica')).toBe('Térmica 80 mm');
  });
});
