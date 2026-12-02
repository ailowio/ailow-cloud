import { mkdirSync } from 'node:fs';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// S31 · D5, D-G10 (plano aprimoramentos-geral-2026-12-01): o passo "Confira e salve" do Novo pedido é uma lista
// editável. Cada linha troca a variação (SKU) dentro do MESMO produto, muda a quantidade e o custo; subtotais e total
// recalculam; trocar para uma variação que já está em outra linha soma nela; o pedido gravado (prova pela API, L-0017)
// tem os SKUs, quantidades e custos novos. Dados com nome único (L-0025). 360×640, 2 temas (L-0015).
test.use({ hasTouch: true });

const TEMAS = ['light', 'dark'] as const;
const PASTA = process.env.E2E_CAPTURAS;
const letras = (s: string) => s.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);
const principal = (page: Page) => page.locator('[data-botao="principal"]');

interface SkuCriado {
  id: string;
  codigo: string;
}

async function criarProduto(
  api: APIRequestContext,
  categoriaId: string,
  nome: string,
  custo: number,
  skus: { tamanho: string; cor: string; estoque_inicial: number }[],
): Promise<SkuCriado[]> {
  const r = await api.post('/produtos', {
    data: {
      nome,
      categoria_id: categoriaId,
      atributos: [],
      fornecedor: null,
      custo_centavos: custo,
      preco_centavos: custo * 2,
      skus: skus.map((s) => ({ ...s, estoque_minimo: 0 })),
    },
  });
  expect(r.status(), await r.text()).toBe(201);
  return ((await r.json()) as { skus: SkuCriado[] }).skus;
}

async function capturar(page: Page, nome: string) {
  if (!PASTA) return;
  mkdirSync(PASTA, { recursive: true });
  await page.screenshot({ path: `${PASTA}/${nome}.png` });
}

/** L-0015: sem rolagem lateral e nenhum elemento da lista passa da borda direita da janela. */
async function semEstouro(page: Page, rotulo: string) {
  const m = await page.evaluate(() => {
    const r = document.documentElement;
    const main = document.getElementById('conteudo');
    const largura = r.clientWidth;
    let maisADireita = 0;
    for (const el of Array.from(document.querySelectorAll('[data-confirmar-pedido] *, [data-folha-trocar] *'))) {
      const b = el.getBoundingClientRect();
      if (b.width > 0 && b.right > maisADireita) maisADireita = b.right;
    }
    return { dw: r.scrollWidth - r.clientWidth, mw: main ? main.scrollWidth - main.clientWidth : 0, extra: maisADireita - largura };
  });
  expect(m.dw, `${rotulo}: rolagem lateral da página`).toBeLessThanOrEqual(0);
  expect(m.mw, `${rotulo}: rolagem lateral do conteúdo`).toBeLessThanOrEqual(0);
  expect(m.extra, `${rotulo}: elemento além da borda direita`).toBeLessThanOrEqual(1);
}

for (const tema of TEMAS) {
  test(`S31 (${tema}): Confira e salve edita variação, quantidade e custo; totais recalculam e o pedido sai certo`, async ({ page }) => {
    test.setTimeout(180_000);
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    const L = letras(s);
    const nomeForn = `Forn S31 ${s}`;
    const nomeCat = `E2E S31 ${s}`;
    const nomeA = `Peça S31 ${s} A`;
    const nomeB = `Peça S31 ${s} B`;
    const preto = `Preto${L}`;
    const nude = `Nude${L}`;

    const f = await api.post('/fornecedores', { data: { nome: nomeForn, whatsapp: `1198${s.slice(0, 7)}`, cnpj: null } });
    expect(f.status(), 'fornecedor de apoio').toBe(201);
    const cat = await api.post('/categorias', { data: { nome: nomeCat, atributos: [], tipo: 'produto' } });
    expect(cat.status()).toBe(201);
    const catId = ((await cat.json()) as { id: string }).id;
    // Produto A (custo 40,00): P·Preto, G·Preto e M·Nude. Produto B (custo 25,50): P·Rosa e P·Azul.
    const skusA = await criarProduto(api, catId, nomeA, 4000, [
      { tamanho: 'P', cor: preto, estoque_inicial: 5 },
      { tamanho: 'G', cor: preto, estoque_inicial: 5 },
      { tamanho: 'M', cor: nude, estoque_inicial: 0 },
    ]);
    const skusB = await criarProduto(api, catId, nomeB, 2550, [
      { tamanho: 'P', cor: `Rosa${L}`, estoque_inicial: 1 },
      { tamanho: 'P', cor: `Azul${L}`, estoque_inicial: 1 },
    ]);
    const aPPreto = skusA[0] as SkuCriado;
    const aGPreto = skusA[1] as SkuCriado;
    const aMNude = skusA[2] as SkuCriado;
    const bPAzul = skusB[1] as SkuCriado;

    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirInicio(page);
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
    await page.getByRole('button', { name: 'Compras' }).first().click();
    await page.getByRole('button', { name: /Pedidos/ }).first().click();
    await page.getByRole('button', { name: 'Novo pedido' }).click();
    await page.getByLabel('Buscar fornecedor').fill(nomeForn);
    await page.getByRole('button', { name: nomeForn }).click();
    await principal(page).click();
    await expect(page.getByRole('heading', { name: 'Quais peças?', level: 2 })).toBeVisible();

    // Passo 2: P·Preto, G·Preto e B·P·Azul (1 de cada).
    const catalogo = page.locator('[data-wizard-catalogo]');
    const adicionar = async (produto: string, tamanho: string, cor: string) => {
      await catalogo.getByRole('button', { name: nomeCat }).click();
      await catalogo.getByRole('button', { name: produto }).click();
      await catalogo.getByRole('button', { name: tamanho, exact: true }).click();
      await catalogo.getByRole('button', { name: new RegExp(`^${cor}`) }).click();
      await expect(catalogo).toHaveAttribute('data-wizard-catalogo', 'categoria');
    };
    await adicionar(nomeA, 'P', preto);
    await adicionar(nomeA, 'G', preto);
    await adicionar(nomeB, 'P', `Azul${L}`);
    await expect(page.getByTestId('barra-carrinho')).toContainText('R$ 105,50');
    await principal(page).click();

    // Passo 3: lista editável, uma linha por variação, cada uma com troca, quantidade, custo e subtotal.
    await expect(page.getByRole('heading', { name: 'Confira e salve', level: 2 })).toBeVisible();
    const lista = page.locator('[data-confirmar-pedido]');
    const linha = (codigo: string) => lista.locator('[data-linha-confirmar]', { hasText: codigo });
    const total = page.locator('[data-total-pedido]');
    await expect(lista.locator('[data-linha-confirmar]')).toHaveCount(3);
    await expect(lista).toContainText(nomeForn);
    await expect(total).toContainText('R$ 105,50');
    await expect(linha(aPPreto.codigo).locator('[data-subtotal-linha]')).toContainText('R$ 40,00');
    await expect(linha(aPPreto.codigo).getByLabel('Custo unitário')).toHaveValue('40,00');
    await semEstouro(page, 'confira e salve');
    await capturar(page, `S31-confira-${tema}`);

    // Trocar G·Preto por P·Preto, que já está em outra linha: as quantidades SOMAM (sobra 1 linha com 2).
    await linha(aGPreto.codigo).getByRole('button', { name: /^Trocar variação/ }).click();
    const folha = page.locator('[data-folha-trocar]');
    await expect(folha).toBeVisible();
    await expect(folha.locator(`[data-sku-codigo="${aGPreto.codigo}"]`)).toContainText('Variação atual');
    await expect(folha.locator(`[data-sku-codigo="${aPPreto.codigo}"]`)).toContainText('Já está no pedido');
    await expect(folha.locator('[data-sku-codigo]')).toHaveCount(3); // só as variações do MESMO produto
    await semEstouro(page, 'folha de trocar');
    await capturar(page, `S31-trocar-${tema}`);
    await folha.locator(`[data-sku-codigo="${aPPreto.codigo}"]`).click();
    await expect(folha).toHaveCount(0);
    await expect(lista.locator('[data-linha-confirmar]')).toHaveCount(2);
    await expect(linha(aGPreto.codigo)).toHaveCount(0);
    await expect(linha(aPPreto.codigo).locator('[data-qtd-carrinho]')).toHaveText('2');
    await expect(total).toContainText('R$ 105,50'); // 2 × 40,00 + 25,50

    // Trocar P·Preto (2 un.) por M·Nude, que está sem estoque (comprar é repor): troca no lugar, mesma quantidade.
    await linha(aPPreto.codigo).getByRole('button', { name: /^Trocar variação/ }).click();
    await folha.locator(`[data-sku-codigo="${aMNude.codigo}"]`).click();
    await expect(linha(aPPreto.codigo)).toHaveCount(0);
    await expect(linha(aMNude.codigo).locator('[data-qtd-carrinho]')).toHaveText('2');
    await expect(linha(aMNude.codigo)).toContainText(nude);

    // Quantidade 3 (stepper) e custo 42,50 (campo de dinheiro): subtotal da linha e total recalculam ao vivo.
    await linha(aMNude.codigo).getByRole('button', { name: /^Mais / }).click();
    await expect(linha(aMNude.codigo).locator('[data-qtd-carrinho]')).toHaveText('3');
    await expect(total).toContainText('R$ 145,50'); // 3 × 40,00 + 25,50
    await linha(aMNude.codigo).getByLabel('Custo unitário').fill('4250');
    await expect(linha(aMNude.codigo).getByLabel('Custo unitário')).toHaveValue('42,50');
    await expect(linha(aMNude.codigo).locator('[data-subtotal-linha]')).toContainText('R$ 127,50');
    await expect(total).toContainText('R$ 153,00'); // 3 × 42,50 + 25,50
    await semEstouro(page, 'confira e salve editado');
    await capturar(page, `S31-editado-${tema}`);

    // Salvar: o pedido gravado tem os SKUs, quantidades e custos novos (prova pela API).
    const resposta = page.waitForResponse((r) => r.url().includes('/compras') && r.request().method() === 'POST');
    await principal(page).click();
    expect((await resposta).ok(), 'POST /compras respondeu ok').toBe(true);
    const todos = (await (await api.get('/compras')).json()) as { pedidos: { id: string; fornecedor_nome: string; total_centavos: number }[] };
    const ped = todos.pedidos.find((p) => p.fornecedor_nome === nomeForn);
    expect(ped, 'o pedido existe na API').toBeTruthy();
    expect(ped?.total_centavos).toBe(15300);
    const det = (await (await api.get(`/compras/${ped?.id}`)).json()) as {
      itens: { sku_id: string; quantidade: number; custo_unitario_centavos: number }[];
    };
    expect(det.itens).toHaveLength(2);
    expect(det.itens.find((i) => i.sku_id === aMNude.id)).toMatchObject({ quantidade: 3, custo_unitario_centavos: 4250 });
    expect(det.itens.find((i) => i.sku_id === bPAzul.id)).toMatchObject({ quantidade: 1, custo_unitario_centavos: 2550 });
    expect(det.itens.some((i) => i.sku_id === aPPreto.id || i.sku_id === aGPreto.id), 'as variações trocadas não foram gravadas').toBe(false);
  });
}
