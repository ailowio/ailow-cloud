import { expect, test, type Page } from '@playwright/test';

// S19 · A6/C6 (D-G19): ao acrescentar/remover uma forma de pagamento, o total é redividido sozinho.
// Peça de R$ 100,00 com nome/código únicos (L-0025): não depende de dados acumulados do dev.
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

const TEMAS = ['dark', 'light'] as const;

async function irAoFechamento(page: Page, tema: (typeof TEMAS)[number]) {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const celular = `119${sufixo}`;
  const cliente = await api.post('/clientes', { data: { nome: `E2E ${sufixo}`, celular, aviso_lgpd: false } });
  expect(cliente.status()).toBe(201);
  const cat = await api.post('/categorias', { data: { nome: `E2E ${sufixo}`, atributos: [], tipo: 'produto' } });
  expect(cat.status()).toBe(201);
  const { id: categoria_id } = (await cat.json()) as { id: string };
  const prod = await api.post('/produtos', {
    data: {
      nome: `Peça E2E ${sufixo}`,
      categoria_id,
      porte: 'slim',
      atributos: [],
      fornecedor: null,
      custo_centavos: 4000,
      preco_centavos: 10000,
      skus: [{ tamanho: 'M', cor: `Cor${sufixo.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string)}`, estoque_inicial: 5, estoque_minimo: 0 }],
    },
  });
  expect(prod.status()).toBe(201);
  const { skus } = (await prod.json()) as { skus: { codigo: string }[] };
  const codigo = skus[0]!.codigo;
  await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/C1: a Nova venda abre em Catálogo
  await page.getByLabel('Buscar').fill(codigo);
  await page.locator('[data-toque="peca"]', { hasText: codigo }).click();
  await page.getByRole('button', { name: 'Finalizar', exact: true }).click();
  await page.getByLabel('Celular do cliente').fill(celular);
  await expect(page.getByText(`E2E ${sufixo}`)).toBeVisible();
}

const valor = (page: Page, i: number) => page.getByRole('textbox', { name: `Valor da forma ${i}` });
const adicionar = (page: Page) => page.getByRole('button', { name: 'Adicionar outra forma' });

for (const tema of TEMAS) {
  test(`R$ 100 em 2 e 3 formas divide sozinho; remover redivide; fecha a venda (360x640, tema ${tema})`, async ({ page }) => {
    await irAoFechamento(page, tema);
    const finalizar = page.getByRole('main').getByRole('button', { name: 'Finalizar', exact: true });
    await page.locator('[data-formas]').getByRole('button', { name: 'Pix' }).click();

    await adicionar(page).click(); // 2 formas
    await expect(valor(page, 1)).toHaveValue('50,00');
    await expect(valor(page, 2)).toHaveValue('50,00');
    await expect(finalizar).toBeEnabled();

    // Edição manual vale até a próxima inclusão.
    await valor(page, 1).fill('70,00');
    await expect(finalizar).toBeDisabled();

    await adicionar(page).click(); // 3 formas: redivide tudo
    await expect(valor(page, 1)).toHaveValue('33,33');
    await expect(valor(page, 2)).toHaveValue('33,33');
    await expect(valor(page, 3)).toHaveValue('33,34');
    await expect(finalizar).toBeEnabled();

    const m = await page.evaluate(() => {
      const raiz = document.documentElement;
      const cortados = [...document.querySelectorAll('main button, main input')].filter((e) => e.scrollWidth > e.clientWidth + 1).length;
      return { transbordo: raiz.scrollWidth - raiz.clientWidth, cortados };
    });
    expect(m.transbordo, 'rolagem horizontal').toBeLessThanOrEqual(0);
    expect(m.cortados, 'controles cortados').toBe(0);
    await page.screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/S19/tres-formas-${tema}.png`, fullPage: true });

    await page.getByRole('button', { name: 'Remover forma 1' }).click(); // remover redivide
    await expect(page.locator('[data-linha-pagamento]')).toHaveCount(2);
    await expect(valor(page, 1)).toHaveValue('50,00');
    await expect(valor(page, 2)).toHaveValue('50,00');

    await adicionar(page).click();
    await expect(valor(page, 3)).toHaveValue('33,34');
    await finalizar.click();
    await expect(page.getByText(/^Venda \d+/).first()).toBeVisible();
    await expect(page.getByText(/ · /).filter({ hasText: '33,34' }).first()).toBeVisible();
    await expect(page.getByText(/ · /).filter({ hasText: '33,33' }).first()).toBeVisible();
  });
}
