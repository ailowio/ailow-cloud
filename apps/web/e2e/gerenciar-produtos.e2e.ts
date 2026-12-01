import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// PR08 / D-P8 (Pedro, 01/12): 4º botão "Gerenciar produtos" em Produtos (Dono) abre a tela de 4 abas
// (Categorias, Tamanhos, Cores, Eixos); Configurações › Categorias chega na mesma tela. 360×640, 2 temas.
// SHOTS_DIR (opcional) guarda os screenshots.

const ABAS = ['Categorias', 'Tamanhos', 'Cores', 'Eixos'] as const;
const TEXTO_EIXOS = 'Um eixo é uma escolha a mais que gera variações';
const TEXTO_CATEGORIAS = 'A ficha (renda, bojo…) descreve a peça e não gera variações.';

async function foto(page: Page, nome: string) {
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${nome}.png` });
}

async function verAsAbas(page: Page) {
  const pop = page.getByRole('dialog', { name: 'Categorias' });
  await expect(pop).toBeVisible();
  await expect(pop.getByText(TEXTO_CATEGORIAS)).toBeVisible();
  for (const a of ABAS) await expect(pop.getByText(a, { exact: true }).first()).toBeVisible();
  await pop.getByText('Tamanhos', { exact: true }).first().click();
  await expect(page.getByRole('dialog', { name: 'Tamanhos' })).toBeVisible();
  await page.getByRole('dialog').getByText('Cores', { exact: true }).first().click();
  await expect(page.getByRole('dialog', { name: 'Cores' })).toBeVisible();
  await page.getByRole('dialog').getByText('Eixos', { exact: true }).first().click();
  const eixos = page.getByRole('dialog', { name: 'Eixos' });
  await expect(eixos).toBeVisible();
  await expect(eixos.getByText(TEXTO_EIXOS)).toBeVisible();
  // Nada recortado na horizontal dentro do pop-up.
  const sobra = await page.evaluate(() => {
    const c = document.querySelector('.mantine-Modal-body') as HTMLElement;
    return { corpo: c.scrollWidth - c.clientWidth, doc: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  expect(sobra).toEqual({ corpo: 0, doc: 0 });
}

for (const tema of ['dark', 'light'] as const) {
  test(`Produtos › Gerenciar produtos abre as 4 abas e o rótulo cabe a 360 px (tema ${tema})`, async ({ page }) => {
    await entrarComoDono(page);
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Produtos' }).first().click();
    const grade = page.locator('[data-grade-acoes]').first();
    const botao = grade.getByRole('button', { name: 'Gerenciar produtos' });
    await expect(botao).toBeVisible();
    const medida = await page.evaluate(() => {
      const g = document.querySelector('[data-grade-acoes]') as HTMLElement;
      const b = [...g.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'Gerenciar produtos') as HTMLElement;
      const t = b.querySelector('p') as HTMLElement;
      const r = b.getBoundingClientRect();
      return {
        rotuloCortado: t.scrollWidth > t.clientWidth,
        botaoCortado: b.scrollWidth > b.clientWidth,
        foraDaTela: r.right > window.innerWidth || r.left < 0,
        grade: g.scrollWidth - g.clientWidth,
      };
    });
    expect(medida).toEqual({ rotuloCortado: false, botaoCortado: false, foraDaTela: false, grade: 0 });
    await foto(page, `grade-4-acoes-${tema}`);
    await botao.click();
    await verAsAbas(page);
    await foto(page, `gerenciar-eixos-${tema}`);
    await page.goBack();
    await expect(page.getByRole('dialog')).toBeHidden();
  });
}

test('Configurações › Categorias chega na mesma tela de Gerenciar produtos', async ({ page }) => {
  await entrarComoDono(page);
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Configurações' }).click();
  await page.getByRole('button', { name: /Categorias/ }).first().click();
  await page.getByRole('button', { name: 'Gerenciar produtos' }).click();
  await verAsAbas(page);
});

test('Vendedor não vê o botão Gerenciar produtos', async ({ page }) => {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const pin = '2468';
  const criado = await api.post('/usuarios', { data: { nome: `Vend PR08 ${sufixo}`, pin } });
  expect(criado.status(), 'vendedor criado').toBe(201);
  const { id: usuario_id } = (await criado.json()) as { id: string };
  expect((await api.post('/acesso/pin', { data: { usuario_id, pin } })).status()).toBe(200);
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await expect(page.getByLabel('Buscar produto')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gerenciar produtos' })).toHaveCount(0);
});
