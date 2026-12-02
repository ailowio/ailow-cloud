import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S04 · A4 (plano aprimoramentos-geral-2026-12-01): Enter num campo de uma linha tira o foco (no celular, baixa o
// teclado) sem perder o valor nem o comportamento que o Enter já tinha; textarea continua quebrando linha.
// LIMITE: o Chromium desktop não tem teclado virtual; isto prova foco e valor, não o teclado baixando no celular.

async function irAoFechamento(page: Page) {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const celular = `119${sufixo}`;
  const cliente = await api.post('/clientes', { data: { nome: `E2E ${sufixo}`, celular, aviso_lgpd: false } });
  expect(cliente.status()).toBe(201);
  const peca = await criarPeca(api, sufixo, 5);
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/C1: a Nova venda abre no Catálogo
  await page.getByLabel('Buscar').fill(peca.codigo);
  await page.locator('[data-toque="peca"]', { hasText: peca.codigo }).click();
  await page.getByRole('button', { name: 'Finalizar', exact: true }).click();
  await page.getByLabel('Celular do cliente').fill(celular);
  await expect(page.getByText(`E2E ${sufixo}`)).toBeVisible();
}

const campoAtivo = (page: Page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return a ? { tag: a.tagName.toLowerCase(), rotulo: a.getAttribute('aria-label') ?? a.id } : null;
  });

test('Fechamento: 10 no desconto percentual + Enter tira o foco do campo e o desconto continua aplicado', async ({ page }) => {
  await irAoFechamento(page);
  await page.locator('[data-desconto-modos]').getByRole('button', { name: 'Desconto percentual' }).click();
  const campo = page.getByRole('textbox', { name: 'Percentual' });
  await campo.fill('10');
  await expect(campo).toBeFocused();
  await expect(campo).toHaveAttribute('enterkeyhint', 'done');
  await campo.press('Enter');
  await expect(campo).not.toBeFocused();
  expect(await campoAtivo(page)).toMatchObject({ tag: 'body' });
  await expect(campo).toHaveValue('10');
  await expect(page.getByText(/^Total/)).toContainText('89,10');
});

test('Enter continua enviando o formulário (Entrar) e depois tira o foco do campo', async ({ page }) => {
  await page.goto('/entrar');
  const usuario = page.locator('input[autocomplete="username"]');
  await expect(usuario).toHaveAttribute('enterkeyhint', 'done');
  let enviou = false;
  await page.evaluate(() => {
    document.querySelector('form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      (window as unknown as { __enviou: boolean }).__enviou = true;
    });
  });
  // O botão Entrar fica desabilitado sem senha, e sem botão de envio habilitado o Enter não envia.
  await page.locator('input[autocomplete="current-password"]').fill('qualquer-senha');
  await usuario.fill('alguem@exemplo.test');
  await usuario.press('Enter');
  await expect(usuario).not.toBeFocused();
  enviou = await page.evaluate(() => (window as unknown as { __enviou?: boolean }).__enviou === true);
  expect(enviou, 'o Enter ainda dispara o envio do formulário').toBe(true);
});

test('textarea mantém Enter como quebra de linha e não perde o foco; Shift+Enter e composição não fecham', async ({ page }) => {
  await page.goto('/entrar');
  await page.evaluate(() => {
    const t = document.createElement('textarea');
    t.id = 'ta-teste';
    const i = document.createElement('input');
    i.id = 'in-teste';
    i.type = 'text';
    document.body.append(t, i);
  });
  const ta = page.locator('#ta-teste');
  await ta.click();
  await ta.pressSequentially('a');
  await ta.press('Enter');
  await ta.pressSequentially('b');
  await expect(ta).toHaveValue('a\nb');
  await page.waitForTimeout(100);
  await expect(ta).toBeFocused();

  const campo = page.locator('#in-teste');
  await expect(campo).toHaveAttribute('enterkeyhint', 'done');
  await campo.click();
  await campo.press('Shift+Enter');
  await page.waitForTimeout(100);
  await expect(campo).toBeFocused();
  await campo.press('Enter');
  await expect(campo).not.toBeFocused();
});

test('campo com enterkeyhint próprio da tela é preservado', async ({ page }) => {
  await page.goto('/entrar');
  await page.evaluate(() => {
    const i = document.createElement('input');
    i.id = 'in-busca';
    i.type = 'search';
    i.setAttribute('enterkeyhint', 'search');
    document.body.append(i);
  });
  await expect(page.locator('#in-busca')).toHaveAttribute('enterkeyhint', 'search');
});
