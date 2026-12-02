import { expect, test } from '@playwright/test';
import { contraste } from '../src/tema/contraste';
import { abrirInicio, entrarComoDono } from './apoio';

// S24 (plano "Aprimoramentos gerais 01/12", A7/C5): na Nova venda o controle Lista | Catálogo tem de ter contraste AA
// (>= 4,5:1) no texto da opção marcada e da não marcada, nos 2 temas, igual ao de Produtos (classe ailow-visao).
// Evidência de código real: cores calculadas do navegador + razão de contraste (tema/contraste.ts), nunca constante.

for (const tema of ['dark', 'light'] as const) {
  test(`Nova venda, Lista | Catálogo (tema ${tema}): texto da opção marcada e da não marcada com contraste AA`, async ({ page }, info) => {
    await entrarComoDono(page);
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Vendas' }).click();

    const controle = page.getByRole('radiogroup', { name: 'Visão das peças' });
    await expect(controle).toBeVisible();
    await expect(controle.locator('label svg')).toHaveCount(2);

    for (const visao of ['Lista', 'Catálogo'] as const) {
      await controle.getByText(visao, { exact: true }).click();
      await page.waitForTimeout(400); // a pílula do indicador desliza até a opção
      const outra = visao === 'Lista' ? 'Catálogo' : 'Lista';

      const cores = await controle.evaluate(
        (el, nomes) => {
          const rotulo = (nome: string) => [...el.querySelectorAll('label')].find((l) => l.textContent?.includes(nome)) as HTMLElement;
          const ind = el.querySelector('.mantine-SegmentedControl-indicator') as HTMLElement;
          const trilho = getComputedStyle(el.closest('.mantine-SegmentedControl-root') as HTMLElement).backgroundColor;
          return {
            marcadaTexto: getComputedStyle(rotulo(nomes[0]!)).color,
            marcadaFundo: getComputedStyle(ind).backgroundColor,
            outraTexto: getComputedStyle(rotulo(nomes[1]!)).color,
            trilho,
          };
        },
        [visao, outra],
      );
      expect(contraste(cores.marcadaTexto, cores.marcadaFundo), `${visao} marcada ${tema}: texto sobre o indicador`).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.outraTexto, cores.trilho), `${outra} não marcada ${tema}: texto sobre o trilho`).toBeGreaterThanOrEqual(4.5);

      const m = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, jan: window.innerWidth }));
      expect(m.doc, 'página sem rolagem horizontal').toBeLessThanOrEqual(m.jan);
      await controle.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.S24_SHOTS ?? info.outputDir}/venda-visao-${visao === 'Lista' ? 'lista' : 'catalogo'}-${tema}.png` });
    }
  });
}
