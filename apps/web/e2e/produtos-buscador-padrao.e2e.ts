import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { contraste } from '../src/tema/contraste';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// S25 · A7, B8 (plano aprimoramentos-geral-2026-12-01): Produtos usa a mesma visualização da Nova venda para achar
// peças: alternância Lista | Catálogo igual, Catálogo como visão padrão, categoria -> produto (-> detalhe) e o
// card padrão da peça na Lista. Dados próprios com nome único (L-0025); 360×640, 2 temas, sem estouro (L-0015).
const TEMAS = ['light', 'dark'] as const;
const PASTA = process.env.S25_SHOTS;
const FASE = process.env.S25_FASE ?? 'depois';

const letras = (s: string) => s.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);

async function montar(api: APIRequestContext, sufixo: string) {
  const nomeCategoria = `Linha Padrao ${letras(sufixo)}`;
  const cat = await api.post('/categorias', { data: { nome: nomeCategoria, atributos: [], tipo: 'produto' } });
  expect(cat.status(), 'categoria').toBe(201);
  const { id: categoria_id } = (await cat.json()) as { id: string };
  const nomeProduto = `Sutia ${letras(sufixo)}`;
  const prod = await api.post('/produtos', {
    data: {
      nome: nomeProduto,
      categoria_id,
      porte: 'slim',
      atributos: [],
      fornecedor: null,
      custo_centavos: 4000,
      preco_centavos: 9900,
      skus: [
        { tamanho: 'M', cor: 'Preto', estoque_inicial: 4, estoque_minimo: 0 },
        { tamanho: 'G', cor: 'Branco', estoque_inicial: 3, estoque_minimo: 0 },
      ],
    },
  });
  expect(prod.status(), 'produto').toBe(201);
  return { nomeCategoria, nomeProduto };
}

/** Assinatura visual da alternância Lista | Catálogo: textos, ícones, altura e cores medidas no navegador. */
async function assinaturaDaAlternancia(page: Page) {
  const grupo = page.getByRole('radiogroup').filter({ has: page.getByRole('radio', { name: 'Catálogo' }) }).first();
  await expect(grupo).toBeVisible();
  return grupo.evaluate((el) => {
    const labels = [...el.querySelectorAll('label')];
    const ativo = labels.find((l) => l.hasAttribute('data-active')) as HTMLElement;
    const indicador = el.querySelector('.mantine-SegmentedControl-indicator') as HTMLElement;
    return {
      textos: labels.map((l) => l.textContent?.trim()),
      icones: labels.map((l) => l.querySelector('svg')?.getAttribute('class')?.match(/tabler-icon-[a-z-]+/)?.[0] ?? null),
      alturas: labels.map((l) => Math.round(l.getBoundingClientRect().height)),
      fundoSelecionado: getComputedStyle(indicador).backgroundColor,
      // Só para o contraste (AA): a Nova venda e Produtos têm trilhos diferentes, o que não é comparado.
      corSelecionado: getComputedStyle(ativo).color,
    };
  });
}

/** O que tem de ser igual entre a venda e Produtos: textos, ícones, alturas e o fundo (cor de ação) da opção marcada. */
const igualdade = (a: Awaited<ReturnType<typeof assinaturaDaAlternancia>>) => ({
  textos: a.textos,
  icones: a.icones,
  alturas: a.alturas,
  fundoSelecionado: a.fundoSelecionado,
});

const semEstouro = (page: Page) =>
  page.evaluate(() => {
    const r = document.documentElement;
    const main = document.querySelector('main');
    const limite = main ? main.getBoundingClientRect().right : window.innerWidth;
    const fora = [...document.querySelectorAll('main button, main .ailow-cartao, main label')].filter((el) => {
      const b = el.getBoundingClientRect();
      return b.width > 0 && (b.right > limite + 0.5 || b.left < -0.5);
    }).length;
    const cortados = [...document.querySelectorAll('main label, main button')].filter(
      (el) => (el as HTMLElement).scrollWidth > (el as HTMLElement).clientWidth + 1,
    ).length;
    return { documento: r.scrollWidth - r.clientWidth, fora, cortados };
  });

async function abrirProdutos(page: Page) {
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await expect(page.getByLabel('Buscar produto')).toBeVisible();
}

// Capturas para comparação visual (só com S25_SHOTS): clica na visão explicitamente, vale antes e depois da mudança.
for (const tema of TEMAS) {
  test(`S25 capturas (${tema})`, async ({ page }) => {
    test.skip(!PASTA, 'só com S25_SHOTS');
    const api = await entrarComoDono(page);
    const { nomeCategoria, nomeProduto } = await montar(api, sufixoUnico());
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirProdutos(page);
    await page.locator('label', { hasText: 'Catálogo' }).click();
    await page.getByLabel('Buscar produto').fill(nomeProduto);
    await page.locator('[data-catalogo-categorias] .ailow-cartao', { hasText: nomeCategoria }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${PASTA}/${FASE}-captura-produtos-produtos-${tema}.png` });
    await page.goBack();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${PASTA}/${FASE}-captura-produtos-catalogo-${tema}.png` });
    await page.locator('label', { hasText: 'Lista' }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${PASTA}/${FASE}-captura-produtos-lista-${tema}.png` });
  });
}

for (const tema of TEMAS) {
  test(`S25 (${tema}): Produtos abre no Catálogo e a alternância é a mesma da Nova venda`, async ({ page }) => {
    const api = await entrarComoDono(page);
    await montar(api, sufixoUnico());
    await page.addInitScript((t) => {
      localStorage.setItem('mantine-color-scheme-value', t);
      localStorage.removeItem('ailow-produtos-visao');
    }, tema);

    await abrirInicio(page);
    await page.getByRole('button', { name: 'Vendas' }).click();
    await expect(page.getByRole('radio', { name: 'Catálogo' })).toBeChecked();
    const venda = await assinaturaDaAlternancia(page);
    if (PASTA) await page.screenshot({ path: `${PASTA}/${FASE}-venda-catalogo-${tema}.png` });
    await page.locator('label', { hasText: 'Lista' }).click();
    await expect(page.getByLabel('Buscar')).toBeVisible();
    if (PASTA) await page.screenshot({ path: `${PASTA}/${FASE}-venda-lista-${tema}.png` });

    await abrirProdutos(page);
    await expect(page.getByRole('radio', { name: 'Catálogo' }), 'Produtos abre no Catálogo').toBeChecked();
    await expect(page.locator('[data-catalogo-categorias]')).toBeVisible();
    const produtos = await assinaturaDaAlternancia(page);
    expect(igualdade(produtos), 'mesma alternância: textos, ícones, alturas e cor de ação').toEqual(igualdade(venda));
    expect(contraste(produtos.corSelecionado, produtos.fundoSelecionado), 'texto da opção marcada com AA').toBeGreaterThanOrEqual(4.5);
    expect(await semEstouro(page)).toEqual({ documento: 0, fora: 0, cortados: 0 });
    if (PASTA) await page.screenshot({ path: `${PASTA}/${FASE}-produtos-catalogo-${tema}.png` });
  });

  test(`S25 (${tema}): Catálogo de Produtos navega como a Nova venda: categoria -> produto -> detalhe`, async ({ page }) => {
    const api = await entrarComoDono(page);
    const { nomeCategoria, nomeProduto } = await montar(api, sufixoUnico());
    await page.addInitScript((t) => {
      localStorage.setItem('mantine-color-scheme-value', t);
      localStorage.removeItem('ailow-produtos-visao');
    }, tema);
    await abrirProdutos(page);
    // Banco compartilhado: a busca estreita a lista (a 1ª página do servidor pode não ter a categoria nova).
    await page.getByLabel('Buscar produto').fill(nomeProduto);

    // Passo 1: mesmo cabeçalho do assistente da venda e o tile da categoria só com ícone + nome.
    await expect(page.getByText('Escolha a categoria', { exact: true })).toBeVisible();
    const tileCategoria = page.locator('[data-catalogo-categorias] .ailow-cartao', { hasText: nomeCategoria });
    await expect(tileCategoria).toBeVisible();
    await tileCategoria.click();

    // Passo 2: produto com preço e selo de estoque (o mesmo tile da venda), sem repetir a categoria.
    await expect(page.getByText('Escolha o produto', { exact: true })).toBeVisible();
    const tileProduto = page.locator('[data-catalogo-produtos] .ailow-cartao', { hasText: nomeProduto });
    await expect(tileProduto).toBeVisible();
    await expect(tileProduto.locator('[data-estoque]')).toHaveText(/7/);
    await expect(tileProduto).toContainText('99,00');
    await expect(tileProduto).not.toContainText(nomeCategoria);
    expect(await semEstouro(page)).toEqual({ documento: 0, fora: 0, cortados: 0 });
    if (PASTA) await page.screenshot({ path: `${PASTA}/${FASE}-produtos-produtos-${tema}.png` });

    // Toque final: abre o produto (não há carrinho em Produtos).
    await tileProduto.click();
    const detalhe = page.getByRole('dialog', { name: 'Produto', exact: true });
    await expect(detalhe.getByText(nomeProduto, { exact: true })).toBeVisible();
  });

  test(`S25 (${tema}): Lista de Produtos acha a peça com o card padrão da venda e abre o produto`, async ({ page }) => {
    const api = await entrarComoDono(page);
    const { nomeProduto } = await montar(api, sufixoUnico());
    await page.addInitScript((t) => {
      localStorage.setItem('mantine-color-scheme-value', t);
      localStorage.removeItem('ailow-produtos-visao');
    }, tema);
    await abrirProdutos(page);
    await page.locator('label', { hasText: 'Lista' }).click();
    await expect(page.getByRole('radio', { name: 'Lista' })).toBeChecked();
    await page.getByLabel('Buscar produto').fill(nomeProduto);

    const card = page.locator('[data-toque="peca"]', { hasText: nomeProduto });
    await expect(card, 'o mesmo card da Nova venda (data-toque=peca)').toHaveCount(1);
    await expect(card.locator('[data-estoque]')).toHaveText(/7/);
    await expect(card).toContainText('99,00');
    expect(await semEstouro(page)).toEqual({ documento: 0, fora: 0, cortados: 0 });
    if (PASTA) await page.screenshot({ path: `${PASTA}/${FASE}-produtos-lista-${tema}.png` });

    await card.click();
    const detalhe = page.getByRole('dialog', { name: 'Produto', exact: true });
    await expect(detalhe.getByText(nomeProduto, { exact: true })).toBeVisible();
  });
}
