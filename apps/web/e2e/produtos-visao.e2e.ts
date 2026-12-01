import { expect, test } from '@playwright/test';
import { contraste } from '../src/tema/contraste';
import { abrirInicio, entrarComoDono } from './apoio';

// PR03 (plano "Aprimoramentos produtos 01/12"): na barra de Produtos, a opção selecionada de Lista | Catálogo fica
// no azul de ação do tema (--ailow-acao), com ícone em cada opção e separação visual clara. 360×640, 2 temas (L-0015).
// Evidência de código real: cores calculadas do navegador + razão de contraste (tema/contraste.ts), nunca constante.

for (const tema of ['dark', 'light'] as const) {
  test(`Lista | Catálogo (tema ${tema}): selecionado na cor de ação com contraste AA, ícones nas 2 opções, sem estouro`, async ({ page }, info) => {
    await entrarComoDono(page);
    await page.addInitScript((t) => {
      localStorage.setItem('mantine-color-scheme-value', t);
      localStorage.removeItem('ailow-produtos-visao');
    }, tema);
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Produtos' }).first().click();
    await expect(page.getByLabel('Buscar produto')).toBeVisible();

    const barra = page.locator('[data-visao-produtos]');
    const acao = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ailow-acao').trim());
    expect(acao, 'token --ailow-acao existe').not.toBe('');

    for (const visao of ['Lista', 'Catálogo'] as const) {
      await barra.getByText(visao, { exact: true }).click();
      await page.waitForTimeout(400); // a pílula do indicador desliza até a opção
      const rotulo = barra.locator('label', { hasText: visao });

      // Cada opção tem um ícone (svg) ao lado do texto.
      await expect(barra.locator('label svg')).toHaveCount(2);
      await expect(rotulo.locator('svg')).toHaveCount(1);

      // O fundo do indicador (a pílula sob a opção selecionada) é a cor de ação; o texto da selecionada tem AA sobre ela.
      const cores = await barra.evaluate((el, nome) => {
        const ind = el.querySelector('.mantine-SegmentedControl-indicator') as HTMLElement;
        const lab = [...el.querySelectorAll('label')].find((l) => l.textContent?.includes(nome)) as HTMLElement;
        return { fundo: getComputedStyle(ind).backgroundColor, texto: getComputedStyle(lab).color };
      }, visao);
      const esperado = await page.evaluate((c) => {
        const t = document.createElement('i');
        t.style.color = c;
        document.body.append(t);
        const v = getComputedStyle(t).color;
        t.remove();
        return v;
      }, acao);
      expect(cores.fundo, `${visao} ${tema}: fundo do selecionado`).toBe(esperado);
      expect(contraste(cores.texto, cores.fundo), `${visao} ${tema}: contraste do texto`).toBeGreaterThanOrEqual(4.5);

      // A opção não selecionada não usa a cor de ação (separação visual).
      const outra = visao === 'Lista' ? 'Catálogo' : 'Lista';
      const fundoOutra = await barra.evaluate((el, nome) => {
        const lab = [...el.querySelectorAll('label')].find((l) => l.textContent?.includes(nome)) as HTMLElement;
        return getComputedStyle(lab).backgroundColor;
      }, outra);
      expect(fundoOutra).not.toBe(esperado);

      // Layout: 360 px sem rolagem horizontal; cada opção ≥ 44 px de altura e o texto cabe.
      const m = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, jan: window.innerWidth }));
      expect(m.doc, 'página').toBeLessThanOrEqual(m.jan);
      for (const l of await barra.locator('label').all()) {
        const c = (await l.boundingBox())!;
        expect(c.height).toBeGreaterThanOrEqual(44);
        expect(await l.evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(true);
      }
      await barra.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.PR03_SHOTS ?? info.outputDir}/visao-${visao === 'Lista' ? 'lista' : 'catalogo'}-${tema}.png` });
    }
  });
}
