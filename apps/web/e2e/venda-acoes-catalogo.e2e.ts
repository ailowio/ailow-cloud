import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// VN-A3 / D-V3: ações da Nova venda numa linha e alternância Lista | Catálogo (assistente embutido).
const TEMAS = ['light', 'dark'] as const;
const CAPTURAS = process.env.E2E_CAPTURAS; // pasta opcional para screenshots

async function abrirVendas(page: Page, tema: (typeof TEMAS)[number]) {
  await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).click();
  await expect(page.locator('[data-grade-acoes]').first()).toBeVisible();
}

/** Tops dos botões da grade (mesma linha ±2 px) e rótulos inteiros (scrollWidth do texto <= clientWidth). */
async function medirAcoes(page: Page, quantidade: number) {
  const m = await page.evaluate(() => {
    const botoes = [...document.querySelectorAll('[data-grade-acoes] button')] as HTMLElement[];
    const raiz = document.documentElement;
    return {
      tops: botoes.map((b) => b.getBoundingClientRect().top),
      rotulosCortados: botoes
        .map((b) => b.querySelector('p, .mantine-Text-root') as HTMLElement | null)
        .filter((t): t is HTMLElement => !!t && t.scrollWidth > t.clientWidth)
        .map((t) => t.textContent),
      botaoEstoura: botoes.filter((b) => b.scrollWidth > b.clientWidth).length,
      rolagemH: raiz.scrollWidth - raiz.clientWidth,
    };
  });
  expect(m.tops).toHaveLength(quantidade);
  expect(Math.max(...m.tops) - Math.min(...m.tops)).toBeLessThanOrEqual(2);
  expect(m.rotulosCortados).toEqual([]);
  expect(m.botaoEstoura).toBe(0);
  expect(m.rolagemH).toBeLessThanOrEqual(0);
}

for (const tema of TEMAS) {
  test(`VN-A3 (${tema}): Dono vê 4 ações numa linha; Catálogo embutido põe no carrinho; Lista mantém o carrinho`, async ({ page }) => {
    const api = await entrarComoDono(page);
    const sufixo = sufixoUnico();
    const peca = await criarPeca(api, sufixo, 5);
    await abrirVendas(page, tema);
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);

    const grade = page.locator('[data-grade-acoes]').first();
    await expect(grade.getByRole('button')).toHaveCount(4);
    await medirAcoes(page, 4);

    // Alternância acima da busca; D-G12/C1: o padrão agora é Catálogo, 1 toque leva à Lista.
    await expect(page.getByRole('radio', { name: 'Catálogo' })).toBeChecked();
    await page.locator('label', { hasText: 'Lista' }).click();
    const lista = page.getByRole('radio', { name: 'Lista' });
    await expect(lista).toBeChecked();
    const yAlternancia = (await page.getByRole('radiogroup').first().boundingBox())!.y;
    const yBusca = (await page.getByLabel('Buscar').boundingBox())!.y;
    expect(yAlternancia).toBeLessThan(yBusca);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/lista-${tema}.png` });

    // Catálogo: assistente na página (sem modal); escolher a peça põe no carrinho e continua no Catálogo.
    await page.locator('label', { hasText: 'Catálogo' }).click();
    const assistente = page.locator('[data-wizard-catalogo]');
    await expect(assistente).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByLabel('Buscar')).toHaveCount(0);
    await page.getByRole('button', { name: `E2E ${sufixo}` }).click();
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/catalogo-produtos-${tema}.png` });
    await page.getByRole('button', { name: /Peça E2E/ }).click();
    await assistente.getByRole('button', { name: 'M', exact: true }).click();
    await assistente.getByRole('button', { name: /^Cor/ }).click();
    await expect(page.getByTestId('barra-carrinho')).toContainText('1');
    await expect(page.getByRole('radio', { name: 'Catálogo' })).toBeChecked();
    await expect(assistente).toHaveAttribute('data-wizard-catalogo', 'categoria');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))).toBeLessThanOrEqual(0);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/catalogo-${tema}.png` });

    // Volta à Lista: carrinho intacto.
    await page.locator('label', { hasText: 'Lista' }).click();
    await expect(page.getByLabel('Buscar')).toBeVisible();
    await expect(page.getByTestId('barra-carrinho')).toContainText('1');
    await page.getByLabel('Buscar').fill(peca.codigo);
    const cartao = page.locator('[data-toque="peca"]', { hasText: peca.codigo });
    await expect(cartao.locator('[data-qtd-carrinho]')).toHaveText('1');
  });
}

test('VN-A3: Vendedor vê 3 ações numa linha', async ({ page }) => {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const nome = `Ana A3 ${sufixo}`;
  const criado = await api.post('/usuarios', { data: { nome, pin: '1357' } });
  expect(criado.status()).toBe(201);
  await api.post('/acesso/sair');

  await page.goto('/');
  await expect(page.getByText('Quem está usando?')).toBeVisible();
  await page.getByRole('button', { name: new RegExp(nome) }).click();
  for (const d of '1357') await page.getByRole('button', { name: d, exact: true }).click();
  await expect(page.getByText('O que vamos fazer?')).toBeVisible();
  await page.getByRole('button', { name: 'Vendas' }).click();
  await expect(page.locator('[data-grade-acoes]').first().getByRole('button')).toHaveCount(3);
  await medirAcoes(page, 3);
});
