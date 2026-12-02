import { expect, test, type Page } from '@playwright/test';
import { criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S17 / B5, B6 / D-G4: na folha da peça a ordem é nome/estoque › Ajuste de estoque › variação (custo) › QR › Histórico
// (último). Dados próprios com nome único (L-0025); medidas vêm do navegador real (L-0017), a 360×640 nos 2 temas.
const TEMAS = ['dark', 'light'] as const;
const SHOTS = 'D:/apps/_scratch/aprimoramento-geral/shots/S17';

async function abrirFolha(page: Page, tema: (typeof TEMAS)[number]) {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const peca = await criarPeca(api, sufixo);
  await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/B8: Produtos abre em Catálogo
  await page.getByLabel('Buscar produto').fill(`Peça E2E ${sufixo}`);
  await page.locator('.ailow-cartao', { hasText: `Peça E2E ${sufixo}` }).first().click();
  await page.locator(`[data-sku-codigo="${peca.codigo}"]`).click();
  const folha = page.getByRole('dialog', { name: 'Peça' });
  await expect(folha).toBeVisible();
  await page.waitForTimeout(400);
  return { folha, peca };
}

for (const tema of TEMAS) {
  test(`folha da peça (tema ${tema}): Ajuste de estoque < variação < QR < Histórico (último), sem estouro`, async ({ page }) => {
    const { folha, peca } = await abrirFolha(page, tema);

    const ajuste = folha.getByText('Ajuste de estoque', { exact: true });
    const custo = folha.locator('[data-custo-variacao]');
    const qr = folha.getByRole('img', { name: `QR do código ${peca.codigo}` });
    const historico = folha.getByText('Histórico', { exact: true });
    await expect(ajuste).toBeVisible();
    await expect(folha.getByText(/mexer no estoque/i)).toHaveCount(0);
    await qr.scrollIntoViewIfNeeded();
    await expect(historico).toBeVisible();

    // Posição vertical no documento (independe da rolagem atual do corpo do modal).
    const tops = await folha.evaluate((el) => {
      const achar = (sel: string) => (el.querySelector(sel) as HTMLElement | null)?.getBoundingClientRect().top ?? NaN;
      const porTexto = (t: string) => {
        const no = [...el.querySelectorAll('p, div, span')].find((n) => n.children.length === 0 && n.textContent?.trim() === t);
        return (no as HTMLElement | undefined)?.getBoundingClientRect().top ?? NaN;
      };
      return {
        ajuste: porTexto('Ajuste de estoque'),
        custo: achar('[data-custo-variacao]'),
        qr: achar('svg[role="img"]'),
        historico: porTexto('Histórico'),
      };
    });
    await expect(custo).toBeVisible();
    expect(tops.ajuste, 'Ajuste antes da variação').toBeLessThan(tops.custo);
    expect(tops.custo, 'variação antes do QR').toBeLessThan(tops.qr);
    expect(tops.qr, 'QR antes do Histórico').toBeLessThan(tops.historico);

    // Histórico é a última seção: nada de conteúdo (exceto o botão Fechar) abaixo dele.
    const ultimo = await folha.evaluate((el) => {
      const titulos = ['Ajuste de estoque', 'Custo desta variação', 'Histórico'];
      const textos = [...el.querySelectorAll('p')].filter((n) => titulos.includes(n.textContent?.trim() ?? ''));
      const maisBaixo = textos.reduce((a, b) => (a.getBoundingClientRect().top > b.getBoundingClientRect().top ? a : b));
      return maisBaixo.textContent?.trim();
    });
    expect(ultimo).toBe('Histórico');
    await expect(ajuste).toBeVisible();

    // L-0015: sem rolagem horizontal; o QR cabe na largura da folha.
    const m = await folha.evaluate((el) => {
      const corpo = el.querySelector('.mantine-Modal-body') as HTMLElement | null;
      const alvo = corpo ?? (el as HTMLElement);
      const svg = el.querySelector('svg[role="img"]') as SVGElement;
      const r = svg.getBoundingClientRect();
      const c = alvo.getBoundingClientRect();
      return { sw: alvo.scrollWidth, cw: alvo.clientWidth, doc: document.documentElement.scrollWidth, docw: document.documentElement.clientWidth, qrDireita: r.right, corpoDireita: c.right };
    });
    expect(m.sw, 'folha sem rolagem horizontal').toBeLessThanOrEqual(m.cw);
    expect(m.doc, 'documento sem rolagem horizontal').toBeLessThanOrEqual(m.docw);
    expect(m.qrDireita, 'QR dentro da folha').toBeLessThanOrEqual(m.corpoDireita);

    await ajuste.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/folha-ajuste-${tema}.png` });
    await qr.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/folha-qr-historico-${tema}.png` });
  });
}
