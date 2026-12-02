import { expect, test, type Page } from '@playwright/test';
import { criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// VN-A4 / D-V4: o aviso de "sem estoque" é um toast vermelho de 5 s, visível na viewport sem rolar, e nunca um
// Alert no fim da lista. A medida vem do DOM (bounding box e relógio do navegador), não de constantes (L-0017).
const MENSAGEM = 'Peça sem estoque — chame o Dono';
const CAPTURAS = process.env.E2E_CAPTURAS;

function toast(page: Page) {
  return page.locator('.mantine-Notifications-notification').filter({ hasText: MENSAGEM });
}

async function conferirToast(page: Page, nome: string) {
  const t = toast(page);
  await expect(t, 'o aviso aparece como toast').toHaveCount(1);
  await expect(t).toBeVisible();
  // O toast entra deslizando do topo: espera a posição estabilizar antes de medir.
  let anterior = '';
  await expect
    .poll(async () => {
      const atual = JSON.stringify(await t.boundingBox());
      const parou = atual === anterior;
      anterior = atual;
      return parou;
    })
    .toBe(true);
  const caixa = (await t.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(caixa.y, 'toast começa dentro da viewport').toBeGreaterThanOrEqual(0);
  expect(caixa.y + caixa.height, 'toast termina dentro da viewport').toBeLessThanOrEqual(vp.height);
  expect(caixa.x).toBeGreaterThanOrEqual(0);
  expect(caixa.x + caixa.width).toBeLessThanOrEqual(vp.width);
  expect(await page.evaluate(() => window.scrollY), 'sem rolar').toBe(0);
  await expect(page.locator('main [role="alert"]'), 'nenhum Alert de estoque na tela').toHaveCount(0);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${nome}.png` });
  const inicio = Date.now();
  await expect(t).toHaveCount(0, { timeout: 8000 });
  const duracao = Date.now() - inicio;
  return duracao;
}

test('VN-A4: sem estoque na Lista (toque no card e +) vira toast de 5 s dentro da viewport', async ({ page }) => {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const peca = await criarPeca(api, sufixo, 1);
  await page.goto('/');
  await page.getByRole('button', { name: 'Vendas' }).click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/C1: a Nova venda abre em Catálogo
  await page.getByLabel('Buscar').fill(peca.codigo);
  const cartao = page.locator('[data-toque="peca"]', { hasText: peca.codigo });
  await cartao.click();
  await expect(cartao.locator('[data-qtd-carrinho]')).toHaveText('1');
  await expect(toast(page)).toHaveCount(0);

  // 2ª peça pelo toque no card.
  const t0 = Date.now();
  await cartao.click();
  const duracaoCard = await conferirToast(page, 'toast-card');
  // Do toque até o sumiço, num relógio só: somar "tempo do clique" + "tempo de conferirToast" deixava de fora o
  // intervalo entre os dois (espera da posição estabilizar + captura), 40-60 ms no Windows local.
  const total1 = Date.now() - t0;
  console.log(`toast (card) sumiu em ~${total1} ms (duracao medida ${duracaoCard} ms)`);
  expect(total1).toBeGreaterThanOrEqual(4500);
  expect(total1).toBeLessThanOrEqual(6000);

  // 2ª peça pelo + do card; toques repetidos não empilham toasts.
  const mais = page.getByRole('button', { name: /^Mais / });
  await mais.click();
  await mais.click();
  await mais.click();
  // Cada toque recria o toast (um por vez): os 5 s contam a partir do último toque.
  const t1 = Date.now();
  await expect(toast(page)).toHaveCount(1);
  const duracaoMais = await conferirToast(page, 'toast-mais');
  const total2 = Date.now() - t1;
  console.log(`toast (+) sumiu em ~${total2} ms (duracao medida ${duracaoMais} ms)`);
  expect(total2).toBeGreaterThanOrEqual(4500);
  expect(total2).toBeLessThanOrEqual(6000);
  await expect(cartao.locator('[data-qtd-carrinho]')).toHaveText('1');
});

test('VN-A4: mesmo comportamento na visão Catálogo', async ({ page }) => {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  await criarPeca(api, sufixo, 1);
  await page.goto('/');
  await page.getByRole('button', { name: 'Vendas' }).click();
  await page.locator('label', { hasText: 'Catálogo' }).click();
  const assistente = page.locator('[data-wizard-catalogo]');
  await page.getByRole('button', { name: `E2E ${sufixo}` }).click();
  await page.getByRole('button', { name: /Peça E2E/ }).click();
  await assistente.getByRole('button', { name: 'M', exact: true }).click();
  await assistente.getByRole('button', { name: /^Cor/ }).click();
  await expect(page.getByTestId('barra-carrinho')).toContainText('1');
  await expect(toast(page)).toHaveCount(0);

  // O assistente volta à lista de categorias: escolhe a mesma peça de novo (2ª unidade, estoque 1).
  await page.getByRole('button', { name: `E2E ${sufixo}` }).click();
  await page.getByRole('button', { name: /Peça E2E/ }).click();
  await assistente.getByRole('button', { name: 'M', exact: true }).click();
  const t0 = Date.now();
  await assistente.getByRole('button', { name: /^Cor/ }).click();
  await conferirToast(page, 'toast-catalogo');
  const total = Date.now() - t0;
  expect(total).toBeGreaterThanOrEqual(4500);
  expect(total).toBeLessThanOrEqual(6000);
});
