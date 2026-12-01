import { describe, expect, it } from 'vitest';
import type { MedidaItem } from '@ailow/shared';
import { aplicarFaixa, faixaTexto, itensDaTabela, linhasDaTabela, tamanhoValido } from './medidas-tamanho';

// PR16 / D-P3: regras puras da tabela de medidas (exibição e edição).
const itens: MedidaItem[] = [
  { tamanho: '38', medida: 'busto', min_cm: 85, max_cm: 89 },
  { tamanho: '38', medida: 'cintura', min_cm: 66, max_cm: 70 },
  { tamanho: '40', medida: 'busto', min_cm: 90, max_cm: 90 },
];

describe('tabela de medidas', () => {
  it('mostra a faixa como "min a max" e "—" quando falta', () => {
    expect(faixaTexto({ min: 77, max: 82 })).toBe('77 a 82');
    expect(faixaTexto(undefined)).toBe('—');
  });

  it('faixa de um valor só (min = max) mostra o número sozinho', () => {
    expect(faixaTexto({ min: 90, max: 90 })).toBe('90');
  });

  it('linhas seguem a ordem gravada dos tamanhos, sem repetir', () => {
    const l = linhasDaTabela(itens);
    expect(l.map((x) => x.tamanho)).toEqual(['38', '40']);
    expect(l[0]?.faixas.busto).toEqual({ min: 85, max: 89 });
    expect(l[0]?.faixas.quadril).toBeUndefined();
    expect(l[1]?.faixas.cintura).toBeUndefined();
  });

  it('itensDaTabela só envia as células preenchidas e preserva a ordem', () => {
    const l = linhasDaTabela(itens);
    expect(itensDaTabela(l)).toEqual(itens);
  });

  it('aplicarFaixa troca uma célula e esvaziar remove o item', () => {
    const l = aplicarFaixa(linhasDaTabela(itens), '38', 'busto', { min: 80, max: 84 });
    expect(l[0]?.faixas.busto).toEqual({ min: 80, max: 84 });
    const vazia = aplicarFaixa(l, '38', 'busto', undefined);
    expect(itensDaTabela(vazia).some((i) => i.tamanho === '38' && i.medida === 'busto')).toBe(false);
  });

  it('tamanho válido: 1 a 3 letras/números maiúsculos', () => {
    expect(tamanhoValido('PP')).toBe(true);
    expect(tamanhoValido('XGG')).toBe(true);
    expect(tamanhoValido('52')).toBe(true);
    expect(tamanhoValido('')).toBe(false);
    expect(tamanhoValido('XGGG')).toBe(false);
    expect(tamanhoValido('p p')).toBe(false);
  });
});
