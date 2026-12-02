import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// S15 / B3 (plano Aprimoramentos gerais 01/12): no passo "Por quanto vende?" o rótulo é só "Markup" e o "%"
// aparece colado ao número dentro do campo (ex.: "100 %"). O valor do campo e o cálculo do preço não mudam.
// Prova no navegador real a 360×640 nos 2 temas (L-0015, L-0017); nomes únicos (L-0025).

const continuar = (page: Page) => page.locator('[data-botao="principal"]').click();

for (const tema of ['dark', 'light'] as const) {
  test(`markup: rótulo "Markup" sem %, "%" ao lado do número, valor 100 intacto (${tema})`, async ({ page }) => {
    test.setTimeout(120_000);
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    const nomeCat = `E2E S15 ${s}`;
    expect((await api.post('/categorias', { data: { nome: nomeCat, atributos: [], tipo: 'produto' } })).status()).toBe(201);

    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Produtos' }).first().click();
    await page.getByRole('button', { name: 'Novo produto' }).first().click();
    await page.getByRole('button', { name: nomeCat }).click();
    await continuar(page);
    await page.getByLabel('Nome do modelo').fill(`Peça S15 ${s}`);
    await continuar(page);
    await page.getByRole('button', { name: 'P', exact: true }).click();
    await continuar(page);
    await page.getByRole('button', { name: 'Preto', exact: true }).click();
    await continuar(page);
    await continuar(page); // grade
    await page.getByLabel('Custo de cada peça').pressSequentially('4500');
    await continuar(page);

    await expect(page.getByRole('heading', { name: 'Por quanto vende?' })).toBeVisible();
    const preco = page.getByLabel('Preço de venda');
    await preco.fill('');
    await preco.pressSequentially('9000');

    // Rótulo exatamente "Markup": nenhum campo com "%" no nome.
    await expect(page.getByLabel('Markup (%)')).toHaveCount(0);
    const markup = page.getByLabel('Markup', { exact: true });
    await expect(markup).toHaveCount(1);
    await expect(markup).toHaveValue('100'); // valor guardado: só o número, sem "%"
    await expect(page.locator('label', { hasText: /^Markup$/ })).toHaveCount(1);

    // "%" visível, dentro do campo e colado ao número.
    const sufixo = page.locator('[data-sufixo-markup]');
    await expect(sufixo).toBeVisible();
    await expect(sufixo).toHaveText('%');
    const medidas = await markup.evaluate((el) => {
      const input = el as HTMLInputElement;
      const suf = document.querySelector('[data-sufixo-markup]') as HTMLElement;
      const ri = input.getBoundingClientRect();
      const rs = suf.getBoundingClientRect();
      const cs = getComputedStyle(input);
      const canvas = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
      canvas.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const largura = canvas.measureText(input.value).width;
      const fimDoTexto = ri.right - parseFloat(cs.paddingRight); // texto alinhado à direita
      return {
        dentro: rs.left >= ri.left && rs.right <= ri.right,
        folga: rs.left - fimDoTexto,
        textoComeca: fimDoTexto - largura,
        alinhado: cs.textAlign,
        estouroCampo: input.scrollWidth > input.clientWidth,
        paginaLateral: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
    expect(medidas.dentro, '% dentro do campo').toBe(true);
    expect(Math.abs(medidas.folga), 'folga entre o número e o %').toBeLessThanOrEqual(12);
    expect(medidas.textoComeca, 'número começa depois do botão −').toBeGreaterThan(56);
    expect(medidas.estouroCampo, 'campo sem estouro').toBe(false);
    expect(medidas.paginaLateral, 'sem rolagem lateral').toBe(false);

    // O cálculo continua igual: +5 pontos => 105 e preço 92,25; sem "%" no valor.
    await page.getByRole('button', { name: 'Mais 5 pontos de markup' }).click();
    await expect(markup).toHaveValue('105');
    await expect(preco).toHaveValue('92,25');

    await markup.fill('100');
    await expect(preco).toHaveValue('90,00');
    await page.screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/S15/markup-${tema}.png` });
  });
}
