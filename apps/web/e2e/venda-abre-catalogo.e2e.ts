import { expect, test } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S10 · C1 (plano aprimoramentos-geral-2026-12-01): a Nova venda abre no Catálogo (mais limpo, sem rolagem);
// 1 toque em "Lista" leva à busca; voltar ao Catálogo funciona. A visão é só memória (D-V3): não há preferência
// gravada por usuário, então o padrão vale para todos.
const TEMAS = ['light', 'dark'] as const;
const PASTA = process.env.S10_SHOTS;

for (const tema of TEMAS) {
  test(`C1 (${tema}): Nova venda abre no Catálogo; 1 toque leva à Lista; voltar ao Catálogo funciona`, async ({ page }) => {
    const api = await entrarComoDono(page);
    const sufixo = sufixoUnico();
    const peca = await criarPeca(api, sufixo, 5);
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Vendas' }).click();
    await expect(page.locator('[data-grade-acoes]').first()).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);

    // Abre em Catálogo: opção marcada, assistente embutido visível, sem campo de busca da Lista.
    await expect(page.getByRole('radio', { name: 'Catálogo' })).toBeChecked();
    await expect(page.locator('[data-wizard-catalogo]')).toBeVisible();
    await expect(page.getByLabel('Buscar')).toHaveCount(0);
    const sem = async () =>
      page.evaluate(() => {
        const r = document.documentElement;
        return r.scrollWidth - r.clientWidth;
      });
    expect(await sem()).toBeLessThanOrEqual(0);
    if (PASTA) await page.screenshot({ path: `${PASTA}/nova-venda-catalogo-${tema}.png` });

    // 1 toque em Lista: busca visível e a peça criada é achada.
    await page.locator('label', { hasText: 'Lista' }).click();
    await expect(page.getByRole('radio', { name: 'Lista' })).toBeChecked();
    await expect(page.getByLabel('Buscar')).toBeVisible();
    await page.getByLabel('Buscar').fill(peca.codigo);
    await expect(page.locator('[data-toque="peca"]', { hasText: peca.codigo })).toBeVisible();
    expect(await sem()).toBeLessThanOrEqual(0);
    if (PASTA) await page.screenshot({ path: `${PASTA}/nova-venda-lista-${tema}.png` });

    // Volta ao Catálogo.
    await page.locator('label', { hasText: 'Catálogo' }).click();
    await expect(page.getByRole('radio', { name: 'Catálogo' })).toBeChecked();
    await expect(page.locator('[data-wizard-catalogo]')).toBeVisible();
    await expect(page.getByLabel('Buscar')).toHaveCount(0);
  });
}
