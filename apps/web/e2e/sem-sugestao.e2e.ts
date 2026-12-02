import { expect, test, type Page } from '@playwright/test';
import { entrarComoDono } from './apoio';

// S02 · A2 (plano aprimoramentos-geral-2026-12-01): fora do login nenhum campo de texto pode ficar com um valor de
// `autocomplete` que o Chrome entenda (a barra de senhas/cartões/endereços nasce daí); o login mantém o dele.
// Medido no DOM renderizado de verdade. LIMITE: o Playwright (Chromium desktop) não tem a barra do Chrome Android;
// isto prova o atributo, não o efeito visual no celular do Pedro.
const TOKEN = 'ailow-sem-sugestao';
const SEM_TEXTO = ['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image', 'hidden'];

async function autocompletes(page: Page) {
  return page.evaluate((semTexto) => {
    return [...document.querySelectorAll<HTMLInputElement>('input, textarea, select')]
      .filter((c) => !(c instanceof HTMLInputElement && semTexto.includes(c.type)))
      .map((c) => ({ tag: c.tagName.toLowerCase(), type: (c as HTMLInputElement).type ?? '', rotulo: c.getAttribute('aria-label') ?? c.id, autocomplete: c.getAttribute('autocomplete') }));
  }, SEM_TEXTO);
}

test('login mantém username e current-password', async ({ page }) => {
  await page.goto('/entrar');
  await expect(page.locator('input[type="password"]')).toBeVisible();
  const campos = await autocompletes(page);
  expect(campos.map((c) => c.autocomplete).sort()).toEqual(['current-password', 'username']);
});

test('telas fora do login: todo campo de texto fica com o token sem sugestão', async ({ page }) => {
  await entrarComoDono(page);
  let total = 0;
  for (const rota of ['/', '/clientes', '/produtos', '/compras', '/financeiro', '/pessoas', '/config', '/vendas']) {
    await page.goto(rota);
    await page.waitForLoadState('networkidle');
    const fora = (await autocompletes(page)).filter((c) => c.autocomplete !== TOKEN);
    expect(fora, `campos fora do token em ${rota}`).toEqual([]);
    total += (await autocompletes(page)).length;
  }
  expect(total, 'o teste enxergou campos de verdade').toBeGreaterThan(0);
});

test('campo criado depois (modal, passo novo) também é marcado, inclusive se alguém volta para "off"', async ({ page }) => {
  await page.goto('/entrar');
  const r = await page.evaluate(async () => {
    const novo = document.createElement('input');
    novo.type = 'text';
    novo.setAttribute('autocomplete', 'off');
    document.body.append(novo);
    await new Promise((res) => setTimeout(res, 50));
    const aposInserir = novo.getAttribute('autocomplete');
    novo.setAttribute('autocomplete', 'street-address');
    await new Promise((res) => setTimeout(res, 50));
    return { aposInserir, aposTrocar: novo.getAttribute('autocomplete') };
  });
  expect(r).toEqual({ aposInserir: TOKEN, aposTrocar: TOKEN });
});
