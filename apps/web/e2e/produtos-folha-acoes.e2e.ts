import { expect, test } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// PR02 (plano "Aprimoramentos produtos 01/12"): na folha do SKU, as 3 ações de estoque ficam numa linha só,
// com ícone e rótulo curto. Evidência do navegador real (360×640), nos 2 temas (L-0015).

for (const tema of ['dark', 'light'] as const) {
  test(`Folha do SKU (tema ${tema}): as 3 ações na mesma linha, ≥ 44 px, sem estouro, e a selecionada marcada`, async ({ page }, info) => {
    const api = await entrarComoDono(page);
    const sufixo = sufixoUnico();
    await criarPeca(api, sufixo, 5);
    const nome = `Peça E2E ${sufixo}`;
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Produtos' }).first().click();
    await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/B8: Produtos abre em Catálogo
    await page.getByLabel('Buscar produto').fill(nome);
    await page.locator('.ailow-cartao', { hasText: nome }).first().click();
    const detalhe = page.getByRole('dialog', { name: 'Produto', exact: true });
    await detalhe.locator('[data-sku-codigo]').first().click();
    const folha = page.getByRole('dialog', { name: 'Peça', exact: true });
    await expect(folha).toBeVisible();
    await page.waitForTimeout(400);

    const grupo = folha.getByRole('group', { name: 'O que aconteceu?' });
    const botoes = grupo.getByRole('button');
    await expect(botoes).toHaveCount(3);
    const nomes = ['Chegou mercadoria (+)', 'Ajustar para mais (+)', 'Tirar do estoque (−)'];
    const tops: number[] = [];
    for (const nome of nomes) {
      const b = grupo.getByRole('button', { name: nome });
      await b.scrollIntoViewIfNeeded();
      const c = (await b.boundingBox())!;
      tops.push(c.y);
      expect(c.height, `${nome}: alvo de toque`).toBeGreaterThanOrEqual(44);
      expect(c.width, `${nome}: alvo de toque`).toBeGreaterThanOrEqual(44);
      // O texto do botão cabe inteiro (sem reticências nem corte).
      const sobra = await b.evaluate((el) => {
        const nos = Array.from(el.querySelectorAll<HTMLElement>('*')).concat(el);
        return nos.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.className);
      });
      expect(sobra, `${nome}: texto cortado`).toEqual([]);
    }
    expect(new Set(tops.map((t) => Math.round(t))).size, `mesmo top das 3 ações: ${tops.join(', ')}`).toBe(1);

    // A linha cabe no contêiner e a página não rola para os lados.
    const medidas = await grupo.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, doc: document.documentElement.scrollWidth, jan: window.innerWidth }));
    expect(medidas.sw, 'linha das ações').toBeLessThanOrEqual(medidas.cw);
    expect(medidas.doc, 'página').toBeLessThanOrEqual(medidas.jan);

    // Selecionada: a primeira vem marcada; tocar muda só a marcada.
    await expect(grupo.getByRole('button', { name: nomes[0] })).toHaveAttribute('aria-pressed', 'true');
    await grupo.getByRole('button', { name: nomes[2] }).click();
    await expect(grupo.getByRole('button', { name: nomes[2] })).toHaveAttribute('aria-pressed', 'true');
    await expect(grupo.getByRole('button', { name: nomes[0] })).toHaveAttribute('aria-pressed', 'false');

    await grupo.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.PR02_SHOTS ?? info.outputDir}/folha-${tema}.png` });
  });
}
