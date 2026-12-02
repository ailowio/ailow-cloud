import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { VIACEP_URL_PADRAO, loadConfig } from './config.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  AUTH_PEPPER: 'pepper-de-teste-com-pelo-menos-32-caracteres',
  TOTP_CHAVE: randomBytes(32).toString('base64'),
};

describe('VIACEP_URL (S08, D-G13)', () => {
  it('o padrão é a API oficial do ViaCEP', () => {
    expect(VIACEP_URL_PADRAO).toBe('https://viacep.com.br/ws');
  });

  it('ausente ou vazia vale como ausente (a API usa o padrão)', () => {
    expect(loadConfig(base).VIACEP_URL).toBeUndefined();
    expect(loadConfig({ ...base, VIACEP_URL: '' }).VIACEP_URL).toBeUndefined();
  });

  it('aceita http(s) e tira a barra final', () => {
    expect(loadConfig({ ...base, VIACEP_URL: 'https://viacep.com.br/ws/' }).VIACEP_URL).toBe('https://viacep.com.br/ws');
    expect(loadConfig({ ...base, VIACEP_URL: 'http://localhost:9999/ws' }).VIACEP_URL).toBe('http://localhost:9999/ws');
  });

  it('falha cedo citando o NOME da variável, sem o valor', () => {
    for (const ruim of ['servidor-sem-esquema.test', 'ftp://x.com/ws', 'nao e url']) {
      let msg = '';
      try {
        loadConfig({ ...base, VIACEP_URL: ruim });
      } catch (e) {
        msg = e instanceof Error ? e.message : '';
      }
      expect(msg).toMatch(/VIACEP_URL/);
      expect(msg).not.toContain(ruim);
    }
  });
});
