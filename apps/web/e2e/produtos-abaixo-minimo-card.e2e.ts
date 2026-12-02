import { expect, test } from '@playwright/test';
import { entrarComoDono, sufixoUnico } from './apoio';

// S16 · B4 · D-G16 (plano aprimoramentos-geral-2026-12-01): Produtos › Abaixo do mínimo usa o mesmo card da Nova venda
// (CartaoPecaVenda), sem preço. O SKU nasce pela API com nome único (L-0025) e mínimo alto para ficar entre os 50 mais urgentes.
// 360×640, 2 temas (L-0015).

for (const tema of ['dark', 'light'] as const) {
  test(`Abaixo do mínimo (tema ${tema}): card no padrão da venda, sem preço, toque abre a folha do SKU`, async ({ page }, info) => {
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    const nome = `Blusa Abaixo do Mínimo E2E ${s}`;
    const cat = await api.post('/categorias', { data: { nome: `E2E card mín ${s}`, atributos: [], tipo: 'produto' } });
    expect(cat.status()).toBe(201);
    const { id: categoria_id } = (await cat.json()) as { id: string };
    const prod = await api.post('/produtos', {
      data: {
        nome,
        categoria_id,
        porte: 'slim',
        atributos: [],
        fornecedor: null,
        custo_centavos: 4000,
        preco_centavos: 9900,
        skus: [{ tamanho: 'M', cor: 'Marinho', estoque_inicial: 1, estoque_minimo: 900 }],
      },
    });
    expect(prod.status(), 'produto abaixo do mínimo').toBe(201);

    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await page.goto('/produtos?estoque=baixo');

    const card = page.locator('[data-toque="peca"]', { hasText: nome });
    await expect(card).toBeVisible();
    await expect(card.getByText(nome)).toBeVisible();
    const minimo = card.locator('[data-caracteristica]', { hasText: 'Mínimo' });
    await expect(minimo).toContainText('900');
    await expect(card.locator('[data-caracteristica]', { hasText: 'Tamanho' })).toContainText('M');
    await expect(card.locator('[data-caracteristica]', { hasText: 'Cor' })).toContainText('Marinho');
    const selo = card.locator('[data-estoque]');
    await expect(selo).toBeVisible();
    await expect(selo).toHaveAttribute('data-tom', /.+/);
    await expect(selo).toContainText('1');
    await expect(card, 'sem valor monetário no card').not.toContainText('R$');
    await expect(card.locator('[data-stepper-qtd]')).toHaveCount(0);

    // Sem estouro: o card e todo texto dentro dele cabem; o fim do card cabe na janela (L-0015).
    const medidas = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, jan: window.innerWidth }));
    expect(medidas.doc, 'sem rolagem horizontal').toBeLessThanOrEqual(medidas.jan);
    const sobra = await card.evaluate((el) => [el, ...el.querySelectorAll('*')].filter((n) => (n as HTMLElement).offsetWidth > 2 && n.scrollWidth > n.clientWidth + 1).length); // o SKU oculto (1 px) não conta
    expect(sobra, 'nenhum texto estoura o card').toBe(0);
    const caixa = (await card.boundingBox())!;
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(medidas.jan);
    const textoNome = (await card.getByText(nome).boundingBox())!;
    expect(textoNome.x + textoNome.width, 'fim do nome dentro do card').toBeLessThanOrEqual(caixa.x + caixa.width);

    const dir = process.env.S16_SHOTS ?? info.outputDir;
    await page.screenshot({ path: `${dir}/abaixo-minimo-${tema}.png` });

    // Tocar abre a folha do SKU como antes.
    await card.click();
    await expect(page.getByRole('dialog').getByText(nome).first()).toBeVisible();
  });
}
