import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, preencherCampo, saldo, sufixoUnico } from './apoio';

// VN-A5 / D-V5: o carrinho mostra "Tamanho: M · Cor: Vermelho" com rótulos (dimmed) e valores em destaque (fw 600).
const TEMAS = ['light', 'dark'] as const;
const CAPTURAS = process.env.E2E_CAPTURAS; // pasta opcional para screenshots
const letras = (s: string) => s.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);

/** Cada linha do carrinho: rótulos e valores certos, valor em 600 e rótulo mais claro, sem estouro em 360 px. */
async function conferirLinhas(page: Page, esperado: { tamanho: string; cor: string }[]) {
  const linhas = page.locator('[data-caracteristicas]');
  await expect(linhas).toHaveCount(esperado.length);
  for (const [n, e] of esperado.entries()) {
    const linha = linhas.nth(n);
    const tam = linha.locator('[data-caracteristica="Tamanho"]');
    const cor = linha.locator('[data-caracteristica="Cor"]');
    await expect(tam).toContainText('Tamanho:');
    await expect(tam).toContainText(e.tamanho);
    await expect(cor).toContainText('Cor:');
    await expect(cor).toContainText(e.cor);
    // O valor fica em destaque (600) e o rótulo não.
    const pesos = await cor.evaluate((el) => {
      const [rotulo, valor] = [...el.querySelectorAll('span')] as HTMLElement[];
      return { rotulo: Number(getComputedStyle(rotulo!).fontWeight), valor: Number(getComputedStyle(valor!).fontWeight) };
    });
    expect(pesos.valor).toBe(600);
    expect(pesos.rotulo).toBeLessThan(600);
  }
  const m = await page.evaluate(() => {
    const raiz = document.documentElement;
    const alvos = [...document.querySelectorAll('[data-caracteristicas]')] as HTMLElement[];
    return {
      rolagemH: raiz.scrollWidth - raiz.clientWidth,
      estouram: alvos.filter((a) => a.scrollWidth > a.clientWidth).length,
      foraDaTela: alvos.filter((a) => a.getBoundingClientRect().right > window.innerWidth).length,
    };
  });
  expect(m.rolagemH).toBeLessThanOrEqual(0);
  expect(m.estouram).toBe(0);
  expect(m.foraDaTela).toBe(0);
}

for (const tema of TEMAS) {
  test(`VN-A5 (${tema}): 2 peças diferentes no carrinho mostram Tamanho e Cor com rótulos`, async ({ page }) => {
    const api = await entrarComoDono(page);
    const s1 = sufixoUnico();
    const s2 = sufixoUnico();
    const p1 = await criarPeca(api, s1, 5);
    const p2 = await criarPeca(api, `${s2.slice(1)}9`, 5);
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Vendas' }).click();
    await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/C1: a Nova venda abre em Catálogo
    for (const p of [p1, p2]) {
      await preencherCampo(page.getByLabel('Buscar'), p.codigo);
      await page.locator('[data-toque="peca"]', { hasText: p.codigo }).click();
    }
    await expect(page.getByTestId('barra-carrinho')).toContainText('2');
    await page.getByRole('button', { name: /^Carrinho com 2 itens/ }).click();
    await expect(page).toHaveURL(/\/vendas\/carrinho$/);
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);

    await conferirLinhas(page, [
      { tamanho: 'M', cor: `Cor${letras(s1)}` },
      { tamanho: 'M', cor: `Cor${letras(`${s2.slice(1)}9`)}` },
    ]);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/carrinho-${tema}.png` });
  });
}

test('VN-A5: o carrinho do Refazer venda também mostra Tamanho e Cor com rótulos', async ({ page }) => {
  test.setTimeout(90_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const peca = await criarPeca(api, s, 5);
  const r = await api.post('/vendas', {
    data: {
      itens: [{ sku_id: peca.skuId, quantidade: 1 }],
      cliente: { celular: `119${s}`, nome: `Refaz ${letras(s)}` },
      desconto: { tipo: 'nenhum' },
      pagamentos: [{ forma: 'pix', valor_centavos: 9900 }],
    },
  });
  expect(r.status(), 'venda original').toBe(201);
  const original = (await r.json()) as { numero: number };
  expect(await saldo(api, peca.skuId)).toBe(4);

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).first().click();
  await page.getByRole('button', { name: /Gerenciar vendas/ }).click();
  await page.getByLabel('Buscar venda').fill(letras(s));
  await page.locator(`[data-venda="${original.numero}"]`).click();
  const modal = page.getByRole('dialog', { name: 'Detalhe da venda' });
  await modal.getByRole('button', { name: 'Refazer venda' }).click();
  const confirmar = page.getByRole('dialog', { name: 'Refazer esta venda' });
  await confirmar.getByLabel('Motivo').fill('Conferir rótulos (E2E)');
  await confirmar.getByRole('button', { name: 'Cancelar e refazer' }).click();

  await expect(page).toHaveURL(/\/vendas\/carrinho$/);
  await conferirLinhas(page, [{ tamanho: 'M', cor: `Cor${letras(s)}` }]);
});
