import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// S14 · B1 (plano aprimoramentos-geral-2026-12-01): no passo "Quanto custou?" com "Custos diferentes por variação"
// aberto, a 360×640 e nos 2 temas, nenhum texto estoura o próprio elemento nem o contêiner que recorta, e a página
// não rola na horizontal. A evidência vem do navegador (L-0015/L-0017); os dados são do próprio teste (L-0025).

const TEMAS = ['dark', 'light'] as const;

interface Estouro {
  elemento: string;
  motivo: string;
}

/** Mede, dentro do passo, todo elemento com texto próprio, o texto dos botões e o placeholder dos campos. */
async function medirEstouros(page: Page): Promise<{ estouros: Estouro[]; paginaRolaNaHorizontal: boolean; medidos: number }> {
  return page.evaluate(() => {
    const raiz = document.querySelector('[data-passo="custo"]');
    if (!raiz) throw new Error('passo de custo não encontrado');
    const estouros: { elemento: string; motivo: string }[] = [];
    let medidos = 0;

    const recorte = (el: Element): number => {
      let pai = el.parentElement;
      while (pai && pai !== document.documentElement) {
        const o = getComputedStyle(pai).overflowX;
        if (o !== 'visible') return pai.getBoundingClientRect().right;
        pai = pai.parentElement;
      }
      return document.documentElement.clientWidth;
    };
    const nome = (el: Element) => `${el.tagName.toLowerCase()}:${(el.textContent ?? '').trim().slice(0, 40)}`;

    for (const el of Array.from(raiz.querySelectorAll('*'))) {
      const proprio = Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '');
      if (proprio) {
        medidos += 1;
        const h = el as HTMLElement;
        if (h.scrollWidth > h.clientWidth) estouros.push({ elemento: nome(el), motivo: `scrollWidth ${h.scrollWidth} > clientWidth ${h.clientWidth}` });
        const fim = h.getBoundingClientRect().right;
        if (fim > recorte(el) + 0.5) estouros.push({ elemento: nome(el), motivo: `fim ${Math.round(fim)} > recorte ${Math.round(recorte(el))}` });
      }
      if (el instanceof HTMLInputElement) {
        medidos += 1;
        const estilo = getComputedStyle(el);
        const util = el.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
        const ctx = document.createElement('canvas').getContext('2d');
        if (ctx && el.placeholder) {
          ctx.font = `${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`;
          const largura = ctx.measureText(el.placeholder).width;
          if (largura > util) estouros.push({ elemento: `placeholder "${el.placeholder}"`, motivo: `${Math.round(largura)} px > ${Math.round(util)} px úteis` });
        }
      }
    }
    const doc = document.documentElement;
    return { estouros, paginaRolaNaHorizontal: doc.scrollWidth > doc.clientWidth, medidos };
  });
}

for (const tema of TEMAS) {
  test(`Custos diferentes por variação (tema ${tema}): nenhum texto estoura a 360 px e a página não rola na horizontal`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    const nomeCat = `E2E B1 ${s}`;
    expect((await api.post('/categorias', { data: { nome: nomeCat, atributos: [], tipo: 'produto' } })).status()).toBe(201);

    const continuar = () => page.locator('[data-botao="principal"]').click();
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Produtos' }).first().click();
    await page.getByRole('button', { name: 'Novo produto' }).first().click();
    await page.getByRole('button', { name: nomeCat }).click();
    await continuar();
    await page.getByLabel('Nome do modelo').fill(`Peça B1 ${s}`);
    await continuar();
    for (const t of ['P', 'M']) await page.getByRole('button', { name: t, exact: true }).click();
    await continuar();
    for (const c of ['Preto', 'Nude']) await page.getByRole('button', { name: c, exact: true }).click();
    await continuar();
    await expect(page.locator('[data-assistente]')).toContainText('4 variações');
    await continuar();

    await expect(page.getByRole('heading', { name: 'Quanto custou?' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
    await page.getByLabel('Custo de cada peça').pressSequentially('1234567');
    await page.getByRole('button', { name: /Custos diferentes por variação/ }).click();
    await expect(page.getByLabel('Custo P · Preto', { exact: true })).toBeVisible();
    await page.getByLabel('Custo P · Preto', { exact: true }).pressSequentially('2000000');
    await expect(page.getByRole('button', { name: 'Custos diferentes por variação (1)' })).toBeVisible();

    const m = await medirEstouros(page);
    await page.screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/S14/custos-variacao-${tema}.png`, fullPage: true });
    expect(m.medidos, 'mediu elementos de verdade').toBeGreaterThan(8);
    expect(m.estouros, 'textos que estouram').toEqual([]);
    expect(m.paginaRolaNaHorizontal, 'rolagem horizontal da página').toBe(false);
  });
}
