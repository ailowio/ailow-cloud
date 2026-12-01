import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// VN-A1 / D-V1: o teclado do PIN segue as medidas do Ailow Pulse (TecladoPin.tsx do Pulse). As medidas reais no
// navegador (360×640, 2 temas) estão em e2e/teclado-pin.e2e.ts; aqui se trava a fonte para a regressão aparecer no verify.
const fonte = readFileSync(fileURLToPath(new URL('./componentes/index.tsx', import.meta.url)), 'utf8');
const inicio = fonte.indexOf('export function TecladoPin');
const corpo = fonte.slice(inicio, fonte.indexOf('/** Carrinho', inicio));

describe('TecladoPin (D-V1)', () => {
  it('existe e foi isolado do restante do arquivo', () => {
    expect(inicio).toBeGreaterThan(-1);
    expect(corpo.length).toBeGreaterThan(200);
  });

  it('teclas de 64 px, espaçamento 10, dígito 26 e ícone com stroke 1.75', () => {
    expect(corpo).toMatch(/spacing=\{10\}/);
    expect(corpo).toMatch(/fz=\{26\}/);
    expect(corpo).toMatch(/stroke=\{1\.75\}/);
    expect(corpo.match(/h=\{64\}/g)?.length).toBe(2); // dígitos e Apagar
  });

  it('linha de situação reservada (mih 44) com prop opcional `situacao`', () => {
    expect(corpo).toMatch(/situacao\?: string/);
    expect(corpo).toMatch(/mih=\{44\}/);
    expect(corpo).toMatch(/role="status"/);
  });

  it('teclado físico: dígitos e Backspace', () => {
    expect(corpo).toMatch(/addEventListener\('keydown'/);
    expect(corpo).toMatch(/removeEventListener\('keydown'/);
    expect(corpo).toMatch(/'Backspace'/);
  });

  it('Apagar fica desabilitado sem dígito', () => {
    expect(corpo).toMatch(/disabled=\{desabilitado \|\| pin\.length === 0\}/);
  });

  it('cores do Cloud preservadas (nada de variáveis do Pulse)', () => {
    expect(corpo).not.toMatch(/pulse-/);
    expect(corpo).toMatch(/var\(--ailow-acao\)/);
  });
});
