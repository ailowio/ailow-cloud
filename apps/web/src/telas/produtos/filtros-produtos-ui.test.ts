import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const fonte = readFileSync(new URL('./FiltrosProdutos.tsx', import.meta.url), 'utf8');

describe('Filtros de produtos: listas na UI do app, não nativas (PR07)', () => {
  it('não usa NativeSelect nem <select> (no celular abriria a lista do sistema)', () => {
    expect(fonte).not.toMatch(/NativeSelect/);
    expect(fonte).not.toMatch(/<select/i);
  });

  it('categoria e cor são grupos de opções (radiogroup) com "Todas" primeiro e aria-checked', () => {
    expect(fonte).toContain('role="radiogroup"');
    expect(fonte).toContain('role="radio"');
    expect(fonte).toContain('aria-checked');
    expect(fonte).toMatch(/value: '', label: 'Todas'/);
    expect(fonte).toMatch(/aria-label=\{props\.rotulo\}/);
  });

  it('cada opção tem alvo de 44 px ou mais e a cor mostra a amostra', () => {
    expect(fonte).toMatch(/mih=\{44\}/);
    expect(fonte).toContain('amostraDaCor');
  });

  it('lista longa (> 12) rola dentro do próprio grupo', () => {
    expect(fonte).toMatch(/> 12/);
    expect(fonte).toMatch(/overflowY: 'auto'/);
  });

  it('as opções saem de TODAS as páginas de produtos, não só da 1ª (loja com mais de 200 perdia opções)', () => {
    expect(fonte).toContain('todasAsPaginas');
    expect(fonte).not.toMatch(/props\.api\.produtos\(\),/);
  });
});
