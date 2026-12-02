import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S18 · B7 + achado da S17 (plano aprimoramentos-geral-2026-12-01), a 360×640 nos 2 temas, perfil Dono:
// (1) a grade de ações de Produtos tem as 4 ações numa linha, com a mesma largura entre si e igual (±2 px) à da grade
//     de Vendas; nenhum rótulo estoura (mede o elemento do TEXTO: reticências não geram rolagem — L-0015);
// (2) na folha do SKU, os 2 botões do card "Custo desta variação" mostram o texto inteiro, dentro do card.
// A evidência vem do navegador (L-0017); os dados são do próprio teste (L-0025). Screenshots em S18_SHOTS, se definido.

const TEMAS = ['dark', 'light'] as const;
const SHOTS = process.env.S18_SHOTS;

interface Medida {
  tops: number[];
  larguras: number[];
  rotulos: { texto: string; sobra: number; linhas: number }[];
  rolagemH: number;
}

async function medirGrade(page: Page): Promise<Medida> {
  return page.evaluate(() => {
    const botoes = [...(document.querySelector('[data-grade-acoes]')?.querySelectorAll('button') ?? [])] as HTMLElement[];
    return {
      tops: botoes.map((b) => b.getBoundingClientRect().top),
      larguras: botoes.map((b) => b.getBoundingClientRect().width),
      rotulos: botoes.map((b) => {
        const t = b.querySelector('.mantine-Text-root') as HTMLElement;
        const lh = parseFloat(getComputedStyle(t).lineHeight);
        return { texto: t.textContent ?? '', sobra: t.scrollWidth - t.clientWidth, linhas: Math.round(t.getBoundingClientRect().height / lh) };
      }),
      rolagemH: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
}

for (const tema of TEMAS) {
  test(`Produtos (Dono, ${tema}): 4 ações numa linha, da largura das de Vendas, rótulos inteiros; folha do SKU com os botões do custo inteiros`, async ({ page }) => {
    test.setTimeout(120_000);
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    await criarPeca(api, s, 5);
    const nome = `Peça E2E ${s}`;
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);

    // Referência: grade de Vendas.
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Vendas' }).click();
    await expect(page.locator('[data-grade-acoes]').first().getByRole('button')).toHaveCount(4);
    const vendas = await medirGrade(page);

    // Produtos.
    await page.goto('/');
    await expect(page.getByText('O que vamos fazer?')).toBeVisible();
    await page.getByRole('button', { name: 'Produtos' }).first().click();
    await expect(page.getByLabel('Buscar produto')).toBeVisible();
    await expect(page.locator('[data-grade-acoes]').first().getByRole('button')).toHaveCount(4);
    const prod = await medirGrade(page);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/grade-produtos-${tema}.png` });

    expect(Math.max(...prod.tops) - Math.min(...prod.tops), `mesma linha (tops ${prod.tops.join(', ')})`).toBeLessThanOrEqual(2);
    expect(Math.max(...prod.larguras) - Math.min(...prod.larguras), `mesma largura entre si (${prod.larguras.join(', ')})`).toBeLessThanOrEqual(2);
    expect(Math.abs(prod.larguras[0]! - vendas.larguras[0]!), `largura igual à de Vendas (${prod.larguras[0]} x ${vendas.larguras[0]})`).toBeLessThanOrEqual(2);
    expect(prod.rotulos.filter((r) => r.sobra > 0), 'rótulos com scrollWidth > clientWidth').toEqual([]);
    expect(prod.rotulos.filter((r) => r.linhas > 2), 'rótulos com mais de 2 linhas').toEqual([]);
    expect(prod.rolagemH, 'página rola na horizontal').toBeLessThanOrEqual(0);

    // Folha do SKU: card de custo.
    await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/B8: Produtos abre em Catálogo
    await page.getByLabel('Buscar produto').fill(nome);
    await page.locator('.ailow-cartao', { hasText: nome }).first().click();
    const detalhe = page.getByRole('dialog', { name: 'Produto', exact: true });
    await detalhe.locator('[data-sku-codigo]').first().click();
    const folha = page.getByRole('dialog', { name: 'Peça', exact: true });
    await expect(folha).toBeVisible();
    await page.waitForTimeout(400);
    const card = folha.locator('[data-custo-variacao]');
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByRole('button')).toHaveCount(2);
    const m = await card.evaluate((el) => {
      const c = el.getBoundingClientRect();
      return [...el.querySelectorAll('button')].map((b) => {
        const t = b.querySelector('.mantine-Button-label') as HTMLElement;
        const r = b.getBoundingClientRect();
        return { texto: t.textContent ?? '', sobraTexto: t.scrollWidth - t.clientWidth, sobraBotao: b.scrollWidth - b.clientWidth, dentro: r.left >= c.left - 0.5 && r.right <= c.right + 0.5 };
      });
    });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/folha-custo-${tema}.png` });
    expect(m.map((b) => b.texto)).toEqual(['Voltar ao custo geral', 'Salvar custo']);
    for (const b of m) {
      expect(b.sobraTexto, `${b.texto}: texto cortado`).toBeLessThanOrEqual(0);
      expect(b.sobraBotao, `${b.texto}: botão estoura`).toBeLessThanOrEqual(0);
      expect(b.dentro, `${b.texto}: dentro do card`).toBe(true);
    }
  });
}
