import { mkdirSync } from 'node:fs';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// S30 · D4, A8 (plano aprimoramentos-geral-2026-12-01): o Novo pedido de compra só nasce no último passo; sair e voltar
// (ou recarregar) oferece "Continuar de onde parou"/"Começar de novo" (mesmo mecanismo e rótulos do Novo produto).
// Dados com nome único (L-0025); o teste acha o próprio fornecedor/peça por nome, não por posição (L-0054). 360×640, 2 temas.
test.use({ hasTouch: true });

const TEMAS = ['light', 'dark'] as const;
const PASTA = process.env.E2E_CAPTURAS;
const letras = (s: string) => s.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);
const principal = (page: Page) => page.locator('[data-botao="principal"]');
const rascunhosNoAparelho = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ailow:rascunho-pedido:')).length);
const textoDoRascunho = (page: Page) =>
  page.evaluate(() => {
    const par = Object.entries(localStorage).find(([k]) => k.startsWith('ailow:rascunho-pedido:'));
    return par ? par[1] : '';
  });

async function capturar(page: Page, nome: string) {
  if (!PASTA) return;
  mkdirSync(PASTA, { recursive: true });
  await page.screenshot({ path: `${PASTA}/${nome}.png` });
}

async function semEstouro(page: Page, rotulo: string) {
  const m = await page.evaluate(() => {
    const r = document.documentElement;
    const main = document.getElementById('conteudo');
    return { dw: r.scrollWidth - r.clientWidth, mw: main ? main.scrollWidth - main.clientWidth : 0 };
  });
  expect(m.dw, `${rotulo}: rolagem lateral da página`).toBeLessThanOrEqual(0);
  expect(m.mw, `${rotulo}: rolagem lateral do conteúdo`).toBeLessThanOrEqual(0);
}

async function criarProduto(api: APIRequestContext, categoriaId: string, nome: string, custo: number, cor: string) {
  const r = await api.post('/produtos', {
    data: {
      nome,
      categoria_id: categoriaId,
      atributos: [],
      fornecedor: null,
      custo_centavos: custo,
      preco_centavos: custo * 2,
      skus: [{ tamanho: 'P', cor, estoque_inicial: 5, estoque_minimo: 0 }],
    },
  });
  expect(r.status(), await r.text()).toBe(201);
  return ((await r.json()) as { skus: { id: string }[] }).skus[0] as { id: string };
}

async function preparar(api: APIRequestContext, s: string) {
  const L = letras(s);
  const nomeForn = `Forn S30 ${s}`;
  const nomeA = `Peça S30 ${s} A`;
  const nomeB = `Peça S30 ${s} B`;
  expect((await api.post('/fornecedores', { data: { nome: nomeForn, whatsapp: `1197${s.slice(0, 7)}`, cnpj: null } })).status()).toBe(201);
  const cat = await api.post('/categorias', { data: { nome: `E2E S30 ${s}`, atributos: [], tipo: 'produto' } });
  expect(cat.status()).toBe(201);
  const catId = ((await cat.json()) as { id: string }).id;
  const skuA = await criarProduto(api, catId, nomeA, 4000, `Rosa${L}`);
  const skuB = await criarProduto(api, catId, nomeB, 2550, `Azul${L}`);
  return { nomeForn, nomeA, nomeB, skuA, skuB };
}

async function abrirNovoPedido(page: Page) {
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Compras' }).first().click();
  await page.getByRole('button', { name: /Pedidos/ }).first().click();
  await page.getByRole('button', { name: 'Novo pedido' }).click();
}

/** Escolhe o fornecedor pelo nome, vai a "Quais peças?" e põe A (2×) e B (1×) pela Lista. Total esperado: R$ 105,50. */
async function preencher(page: Page, nomeForn: string, nomeA: string, nomeB: string) {
  await page.getByLabel('Buscar fornecedor').fill(nomeForn);
  await page.getByRole('button', { name: nomeForn }).click();
  await principal(page).click();
  await expect(page.getByRole('heading', { name: 'Quais peças?', level: 2 })).toBeVisible();
  await page.locator('label', { hasText: 'Lista' }).click();
  const busca = page.getByLabel('Buscar peça');
  await busca.fill(nomeA);
  const cartaoA = page.locator('[data-toque="peca"]', { hasText: nomeA });
  await cartaoA.click();
  await cartaoA.click();
  await expect(cartaoA.locator('[data-qtd-carrinho]')).toHaveText('2');
  await busca.fill(nomeB);
  const cartaoB = page.locator('[data-toque="peca"]', { hasText: nomeB });
  await cartaoB.click();
  await expect(cartaoB.locator('[data-qtd-carrinho]')).toHaveText('1');
  await expect(page.getByTestId('barra-carrinho')).toContainText('R$ 105,50');
}

for (const tema of TEMAS) {
  test(`S30 (${tema}): sair e voltar oferece Continuar; restaura fornecedor, itens, quantidades e passo; salvar apaga`, async ({ page }) => {
    test.setTimeout(150_000);
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    const { nomeForn, nomeA, nomeB, skuA, skuB } = await preparar(api, s);

    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirNovoPedido(page);
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
    // Sem rascunho nenhum a oferta não aparece.
    await expect(page.locator('[data-rascunho-oferta]')).toHaveCount(0);
    await preencher(page, nomeForn, nomeA, nomeB);

    // A gravação é atrasada em ~400 ms: espera aparecer no aparelho (com o passo "pecas" e o fornecedor).
    await expect.poll(() => rascunhosNoAparelho(page)).toBe(1);
    await expect.poll(() => textoDoRascunho(page)).toContain(nomeB);
    expect(await textoDoRascunho(page)).toContain('"passo":"pecas"');
    expect(await textoDoRascunho(page)).toContain(nomeForn);

    // Sai do assistente pela seta da Moldura (Voltar; a 1ª recua um passo, a 2ª sai) e volta a Novo pedido: a oferta aparece.
    await page.getByRole('button', { name: /^Voltar para/ }).first().click();
    await expect(page.getByRole('heading', { name: 'De quem vai comprar?', level: 2 })).toBeVisible();
    await page.getByRole('button', { name: /^Voltar para/ }).first().click();
    await expect(page.getByRole('button', { name: 'Novo pedido' })).toBeVisible();
    await page.getByRole('button', { name: 'Novo pedido' }).click();
    const oferta = page.locator('[data-rascunho-oferta]');
    await expect(oferta).toBeVisible();
    await expect(oferta).toContainText('Você tem um pedido começado');
    await expect(oferta).toContainText(nomeForn);
    await expect(oferta).toContainText('3 peças');
    await expect(page.getByRole('button', { name: 'Continuar de onde parou' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Começar de novo' })).toBeVisible();
    await semEstouro(page, 'oferta');
    await capturar(page, `S30-oferta-${tema}`);

    // Continuar: restaura fornecedor e itens (saiu do 1º passo; a restauração do passo salvo é provada no teste de recarregar).
    await page.getByRole('button', { name: 'Continuar de onde parou' }).click();
    await expect(oferta).toHaveCount(0);
    await page.getByLabel('Buscar fornecedor').fill(nomeForn);
    await expect(page.getByRole('button', { name: nomeForn })).toHaveAttribute('aria-pressed', 'true');
    await principal(page).click();
    await expect(page.getByRole('heading', { name: 'Quais peças?', level: 2 })).toBeVisible();
    const barra = page.getByTestId('barra-carrinho');
    await expect(barra).toContainText('R$ 105,50');
    await expect(barra.getByRole('button')).toHaveAccessibleName(/3 itens/);
    await barra.getByRole('button').click();
    const resumo = page.locator('[data-resumo-pedido]');
    await expect(resumo.locator('[data-linha-pedido]')).toHaveCount(2);
    await expect(resumo).toContainText(nomeA);
    await expect(resumo).toContainText(nomeB);
    await capturar(page, `S30-restaurado-${tema}`);
    await page.getByRole('button', { name: 'Voltar às peças' }).click();

    // Confira e salve mostra o fornecedor e o total; salvar cria o pedido certo e apaga o rascunho.
    await principal(page).click();
    await expect(page.getByRole('heading', { name: 'Confira e salve', level: 2 })).toBeVisible();
    await expect(page.locator('[data-assistente]')).toContainText(nomeForn);
    await expect(page.locator('[data-assistente]')).toContainText('R$ 105,50');
    const resposta = page.waitForResponse((r) => r.url().includes('/compras') && r.request().method() === 'POST');
    await principal(page).click();
    expect((await resposta).ok(), 'POST /compras respondeu ok').toBe(true);
    await expect.poll(() => rascunhosNoAparelho(page)).toBe(0);

    const lista = (await (await api.get('/compras')).json()) as { pedidos: { id: string; fornecedor_nome: string; total_centavos: number }[] };
    const ped = lista.pedidos.find((p) => p.fornecedor_nome === nomeForn);
    expect(ped, 'o pedido existe na API').toBeTruthy();
    expect(ped?.total_centavos).toBe(10550);
    const det = (await (await api.get(`/compras/${ped?.id}`)).json()) as {
      itens: { sku_id: string; quantidade: number; custo_unitario_centavos: number }[];
    };
    expect(det.itens.find((i) => i.sku_id === skuA.id)).toMatchObject({ quantidade: 2, custo_unitario_centavos: 4000 });
    expect(det.itens.find((i) => i.sku_id === skuB.id)).toMatchObject({ quantidade: 1, custo_unitario_centavos: 2550 });

    // Salvo: novo pedido não oferece nada.
    await page.reload();
    await abrirNovoPedido(page);
    await expect(page.getByRole('heading', { name: 'De quem vai comprar?', level: 2 })).toBeVisible();
    await expect(page.locator('[data-rascunho-oferta]')).toHaveCount(0);
  });
}

test('S30: recarregar a página mantém; "Começar de novo" limpa e Cancelar mantém', async ({ page }) => {
  test.setTimeout(150_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const { nomeForn, nomeA, nomeB } = await preparar(api, s);

  await abrirNovoPedido(page);
  await preencher(page, nomeForn, nomeA, nomeB);
  await expect.poll(() => textoDoRascunho(page)).toContain(nomeB);
  expect(await textoDoRascunho(page)).toContain('"passo":"pecas"');

  // Recarregar a página (a rota e o passo ficam no histórico): o rascunho é oferecido e Continuar restaura tudo.
  await page.reload();
  const oferta = page.locator('[data-rascunho-oferta]');
  await expect(oferta).toBeVisible();
  await expect(oferta).toContainText(nomeForn);
  await page.getByRole('button', { name: 'Continuar de onde parou' }).click();
  await expect(page.getByRole('heading', { name: 'Quais peças?', level: 2 })).toBeVisible();
  await expect(page.getByTestId('barra-carrinho')).toContainText('R$ 105,50');

  // Cancelar (no 1º passo) mantém o rascunho.
  await page.locator('[data-botao="secundario"]').click();
  await expect(page.getByRole('heading', { name: 'De quem vai comprar?', level: 2 })).toBeVisible();
  await page.locator('[data-botao="secundario"]').click();
  await expect(page.getByRole('button', { name: 'Novo pedido' })).toBeVisible();
  expect(await rascunhosNoAparelho(page)).toBe(1);
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await expect(oferta).toBeVisible();

  // Começar de novo apaga o rascunho; o assistente segue vazio.
  await page.getByRole('button', { name: 'Começar de novo' }).click();
  await expect(oferta).toHaveCount(0);
  await expect.poll(() => rascunhosNoAparelho(page)).toBe(0);
  await expect(page.getByLabel('Buscar fornecedor')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await expect(oferta).toHaveCount(0);
  expect(await rascunhosNoAparelho(page)).toBe(0);
});
