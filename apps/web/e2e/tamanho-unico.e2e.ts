import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// PR10 (plano Aprimoramentos produtos 01/12): "Tamanho único" é exclusivo no passo "Quais tamanhos?".
// Marcar o único desmarca letras e numerações; marcar qualquer outro desmarca o único. 360×640.

const continuar = (page: Page) => page.locator('[data-botao="principal"]').click();
const chip = (page: Page, nome: string) => page.locator('[data-passo="tamanhos"]').getByRole('button', { name: nome, exact: true });

test('Tamanho único e os demais tamanhos se excluem no passo de tamanhos', async ({ page }) => {
  test.setTimeout(90_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const nomeCat = `E2E Unico ${s}`;
  expect((await api.post('/categorias', { data: { nome: nomeCat, atributos: [], tipo: 'produto' } })).status()).toBe(201);

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await page.getByRole('button', { name: 'Novo produto' }).first().click();
  await page.getByRole('button', { name: nomeCat }).click();
  await continuar(page);
  await page.getByLabel('Nome do modelo').fill(`Peça Único ${s}`);
  await page.getByRole('button', { name: 'Slim' }).click();
  await continuar(page);
  await expect(page.getByRole('heading', { name: 'Quais tamanhos?' })).toBeVisible();

  // Letras e numeração marcadas; marcar o único desmarca todas.
  await chip(page, 'P').click();
  await chip(page, 'M').click();
  await chip(page, '42').click();
  await expect(chip(page, 'P')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, '42')).toHaveAttribute('aria-pressed', 'true');
  await chip(page, 'U').click();
  await expect(chip(page, 'U')).toHaveAttribute('aria-pressed', 'true');
  for (const t of ['P', 'M', '42']) {
    await expect(chip(page, t), `${t} desmarcado`).toHaveAttribute('aria-pressed', 'false');
  }
  await expect(page.locator('[data-passo="tamanhos"] [aria-pressed="true"]')).toHaveCount(1);

  // Marcar outro desmarca o único.
  await chip(page, 'G').click();
  await expect(chip(page, 'G')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'U')).toHaveAttribute('aria-pressed', 'false');

  // Numeração também tira o único; e voltar ao único tira a numeração.
  await chip(page, 'U').click();
  await chip(page, '44').click();
  await expect(chip(page, 'U')).toHaveAttribute('aria-pressed', 'false');
  await expect(chip(page, '44')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-passo="tamanhos"] [aria-pressed="true"]')).toHaveCount(1);
});
