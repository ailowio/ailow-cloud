import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aplicarEnterKeyHint, deveFecharTeclado, ehCampoDeUmaLinha, type AlvoLike } from './lib/enter-fecha-teclado';

// S04 · A4 (plano aprimoramentos-geral-2026-12-01): Enter em campo de uma linha fecha o teclado depois do
// comportamento normal. A prova no navegador (foco saindo e valor mantido) está em e2e/enter-fecha-teclado.e2e.ts.

function alvo(tag: string, atributos: Record<string, string> = {}, extra: Partial<AlvoLike> = {}): AlvoLike & { attrs: Record<string, string> } {
  const attrs = { ...atributos };
  return {
    tagName: tag,
    attrs,
    getAttribute: (n) => attrs[n] ?? null,
    setAttribute: (n, v) => {
      attrs[n] = v;
    },
    ...extra,
  };
}

const enter = (target: AlvoLike | null, extra: { shiftKey?: boolean; isComposing?: boolean; key?: string } = {}) =>
  deveFecharTeclado({ key: 'Enter', shiftKey: false, isComposing: false, target, ...extra });

describe('Enter fecha o teclado (A4)', () => {
  it('fecha em input de texto, número, tel, e-mail, busca, senha e sem type', () => {
    for (const type of ['text', 'number', 'tel', 'email', 'search', 'password', 'url']) {
      expect(enter(alvo('INPUT', { type })), type).toBe(true);
    }
    expect(enter(alvo('INPUT'))).toBe(true);
  });

  it('não fecha em textarea nem em contenteditable (Enter é quebra de linha)', () => {
    expect(enter(alvo('TEXTAREA'))).toBe(false);
    expect(enter(alvo('DIV', { contenteditable: 'true' }))).toBe(false);
  });

  it('não fecha com Shift+Enter, durante composição (IME) nem em outra tecla', () => {
    expect(enter(alvo('INPUT'), { shiftKey: true })).toBe(false);
    expect(enter(alvo('INPUT'), { isComposing: true })).toBe(false);
    expect(enter(alvo('INPUT'), { key: 'a' })).toBe(false);
    expect(enter(alvo('INPUT'), { key: 'Tab' })).toBe(false);
  });

  it('não mexe em campo somente leitura (CampoData abre o calendário com Enter), desabilitado, checkbox, botão ou data nativa', () => {
    expect(enter(alvo('INPUT', {}, { readOnly: true }))).toBe(false);
    expect(enter(alvo('INPUT', {}, { disabled: true }))).toBe(false);
    for (const type of ['checkbox', 'radio', 'button', 'submit', 'file', 'range', 'date']) {
      expect(ehCampoDeUmaLinha(alvo('INPUT', { type })), type).toBe(false);
    }
    expect(enter(null)).toBe(false);
  });
});

describe('enterkeyhint="done" onde a tela não definiu o dela', () => {
  it('campo sem enterkeyhint recebe "done"', () => {
    const c = alvo('INPUT', { type: 'text' });
    expect(aplicarEnterKeyHint(c)).toBe(true);
    expect(c.attrs.enterkeyhint).toBe('done');
  });

  it('mantém next/go/search/send que a tela já definiu', () => {
    for (const hint of ['next', 'go', 'search', 'send']) {
      const c = alvo('INPUT', { type: 'text', enterkeyhint: hint });
      expect(aplicarEnterKeyHint(c)).toBe(false);
      expect(c.attrs.enterkeyhint).toBe(hint);
    }
  });

  it('não marca textarea, checkbox nem campo somente leitura', () => {
    expect(aplicarEnterKeyHint(alvo('TEXTAREA'))).toBe(false);
    expect(aplicarEnterKeyHint(alvo('INPUT', { type: 'checkbox' }))).toBe(false);
    expect(aplicarEnterKeyHint(alvo('INPUT', {}, { readOnly: true }))).toBe(false);
  });
});

describe('instalação', () => {
  it('main.tsx instala o comportamento global', () => {
    const main = readFileSync(new URL('./main.tsx', import.meta.url), 'utf8');
    expect(main).toMatch(/instalarEnterFechaTeclado\(\)/);
  });
});
