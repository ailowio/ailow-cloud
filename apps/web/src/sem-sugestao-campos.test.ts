import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { marcarSemSugestao, TOKEN_SEM_SUGESTAO, type CampoLike } from './lib/sem-sugestao';

// S02 · A2 (plano aprimoramentos-geral-2026-12-01): fora do login, nenhum campo pode deixar o Chrome do Android abrir a
// barra de senhas/cartões/endereços. `autocomplete="off"` o Chrome ignora para esses dados (ver lib/sem-sugestao.ts),
// então o app troca, num ponto só, o valor de todo campo fora do login por um token que o navegador não reconhece.
// A medida no DOM renderizado de verdade está em e2e/sem-sugestao.e2e.ts.

function campo(tag: string, atributos: Record<string, string> = {}, form: CampoLike['form'] = null): CampoLike & { attrs: Record<string, string> } {
  const attrs = { ...atributos };
  return {
    tagName: tag,
    attrs,
    form,
    getAttribute: (n) => attrs[n] ?? null,
    setAttribute: (n, v) => {
      attrs[n] = v;
    },
  };
}

const formDeLogin = { querySelector: (s: string) => (s.includes('username') ? {} : null) };
const formSemUsuario = { querySelector: () => null };

describe('sem barra de preenchimento fora do login (A2)', () => {
  it('campo com autocomplete="off" vira o token não reconhecido', () => {
    const c = campo('INPUT', { type: 'text', autocomplete: 'off' });
    expect(marcarSemSugestao(c)).toBe(true);
    expect(c.attrs.autocomplete).toBe(TOKEN_SEM_SUGESTAO);
  });

  it('o token não é "on"/"off" nem nenhum token padrão de preenchimento', () => {
    expect(TOKEN_SEM_SUGESTAO).not.toMatch(/^(on|off)$/);
    expect(TOKEN_SEM_SUGESTAO).not.toMatch(/(name|tel|address|street|postal|cc-|email|username|password|one-time-code|organization|bday)/);
  });

  it('campo sem atributo, textarea e select também são marcados', () => {
    for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) {
      const c = campo(tag);
      marcarSemSugestao(c);
      expect(c.attrs.autocomplete, tag).toBe(TOKEN_SEM_SUGESTAO);
    }
  });

  it('tokens de dado pessoal fora do login (tel, street-address, organization, cc-number) também são trocados', () => {
    for (const t of ['tel', 'street-address', 'organization', 'cc-number', 'new-password']) {
      const c = campo('INPUT', { type: 'text', autocomplete: t });
      marcarSemSugestao(c);
      expect(c.attrs.autocomplete, t).toBe(TOKEN_SEM_SUGESTAO);
    }
  });

  it('o login mantém username e current-password (senha só quando o formulário tem o campo username)', () => {
    const usuario = campo('INPUT', { type: 'email', autocomplete: 'username' }, formDeLogin);
    const senha = campo('INPUT', { type: 'password', autocomplete: 'current-password' }, formDeLogin);
    expect(marcarSemSugestao(usuario)).toBe(false);
    expect(marcarSemSugestao(senha)).toBe(false);
    expect(usuario.attrs.autocomplete).toBe('username');
    expect(senha.attrs.autocomplete).toBe('current-password');
  });

  it('"Sua senha" de um modal (current-password sem username no formulário) perde o preenchimento', () => {
    const solta = campo('INPUT', { type: 'password', autocomplete: 'current-password' }, formSemUsuario);
    marcarSemSugestao(solta);
    expect(solta.attrs.autocomplete).toBe(TOKEN_SEM_SUGESTAO);
    const semForm = campo('INPUT', { type: 'password', autocomplete: 'current-password' });
    marcarSemSugestao(semForm);
    expect(semForm.attrs.autocomplete).toBe(TOKEN_SEM_SUGESTAO);
  });

  it('campo que não recebe texto (checkbox, radio, botão, hidden) fica como está', () => {
    for (const type of ['checkbox', 'radio', 'button', 'submit', 'hidden', 'file']) {
      const c = campo('INPUT', { type, autocomplete: 'off' });
      expect(marcarSemSugestao(c), type).toBe(false);
      expect(c.attrs.autocomplete, type).toBe('off');
    }
  });

  it('é idempotente: campo já marcado não é reescrito', () => {
    const c = campo('INPUT', { type: 'text', autocomplete: TOKEN_SEM_SUGESTAO });
    expect(marcarSemSugestao(c)).toBe(false);
  });

  it('main.tsx instala a proteção no arranque (um ponto só)', () => {
    const main = readFileSync(new URL('./main.tsx', import.meta.url), 'utf8');
    expect(main).toMatch(/instalarSemSugestao\(\)/);
  });
});
