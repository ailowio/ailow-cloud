import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// PR14 / D-P1 (plano Aprimoramentos produtos 01/12): Modelagem (Slim, Plus) é eixo de grade da categoria.
// Categoria sem o eixo não pergunta; com o eixo ligado, Slim + Plus dobram as variações e os códigos saem -SLI / -PLU;
// produto legado com porte continua exibindo, e produto sem porte não mostra "Sem modelagem".
// Dados com nome único (L-0025): cada teste cria a própria categoria e o próprio eixo e busca por eles.

const continuar = (page: Page) => page.locator('[data-botao="principal"]').click();

async function abrirNovoProduto(page: Page) {
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await page.getByRole('button', { name: 'Novo produto' }).first().click();
}

async function criarCategoria(api: APIRequestContext, nome: string): Promise<string> {
  const r = await api.post('/categorias', { data: { nome, atributos: [], tipo: 'produto' } });
  expect(r.status(), await r.text()).toBe(201);
  return ((await r.json()) as { id: string }).id;
}

async function eixosDeSistema(api: APIRequestContext) {
  const lib = (await (await api.get('/eixos-grade')).json()) as { eixos: { id: string; slug: string }[] };
  const tam = lib.eixos.find((e) => e.slug === 'tamanho');
  const cor = lib.eixos.find((e) => e.slug === 'cor');
  if (!tam || !cor) throw new Error('eixos de sistema ausentes');
  return { tam: tam.id, cor: cor.id };
}

/** Eixo "Modelagem" próprio do teste (nome único) com Slim = SLI e Plus = PLU. */
async function criarEixoModelagem(api: APIRequestContext, nome: string): Promise<{ id: string; slug: string }> {
  const r = await api.post('/eixos-grade', { data: { nome, tipo_valor: 'texto' } });
  expect(r.status(), await r.text()).toBe(201);
  const eixo = (await r.json()) as { id: string; slug: string };
  for (const [valor, codigo] of [['Slim', 'SLI'], ['Plus', 'PLU']] as const) {
    const v = await api.post(`/eixos-grade/${eixo.id}/valores`, { data: { nome: valor, codigo } });
    expect(v.status(), await v.text()).toBe(201);
  }
  return eixo;
}

test('categoria sem o eixo Modelagem não pergunta Slim/Plus', async ({ page }) => {
  test.setTimeout(90_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const nomeCat = `E2E P14 sem ${s}`;
  await criarCategoria(api, nomeCat);

  await abrirNovoProduto(page);
  await page.getByRole('button', { name: nomeCat }).click();
  await continuar(page);
  await expect(page.getByRole('heading', { name: 'Nome', exact: true })).toBeVisible();
  await expect(page.getByText('Porte', { exact: true })).toHaveCount(0);
  await page.getByLabel('Nome do modelo').fill(`Peça P14 ${s}`);
  await continuar(page);
  // Vai direto para os tamanhos: nenhum passo de eixo no meio.
  await expect(page.getByRole('heading', { name: 'Quais tamanhos?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Slim' })).toHaveCount(0);
});

test('categoria com Modelagem ligada: Slim + Plus dobram as variações e os códigos saem -SLI e -PLU', async ({ page }) => {
  test.setTimeout(120_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const nomeCat = `E2E P14 com ${s}`;
  const nomeEixo = `Modelagem ${s}`;
  const catId = await criarCategoria(api, nomeCat);
  const eixo = await criarEixoModelagem(api, nomeEixo);
  const sis = await eixosDeSistema(api);
  const put = await api.put(`/categorias/${catId}/eixos`, {
    data: {
      eixos: [
        { eixo_id: sis.tam, seq: 0 },
        { eixo_id: sis.cor, seq: 1 },
        { eixo_id: eixo.id, seq: 2 },
      ],
    },
  });
  expect(put.status()).toBe(204);

  await abrirNovoProduto(page);
  await page.getByRole('button', { name: nomeCat }).click();
  await continuar(page);
  await page.getByLabel('Nome do modelo').fill(`Peça P14 ${s}`);
  await continuar(page);
  for (const t of ['P', 'M']) await page.getByRole('button', { name: t, exact: true }).click();
  await continuar(page);
  await page.getByRole('button', { name: 'Preto', exact: true }).click();
  await continuar(page);

  // Passo do eixo: só aparece porque a categoria o liga.
  await expect(page.getByRole('heading', { name: new RegExp(`^Quais ${nomeEixo.toLowerCase()}\\?$`) })).toBeVisible();
  await page.getByRole('button', { name: 'Slim' }).click();
  await page.getByRole('button', { name: 'Plus' }).click();
  await continuar(page);

  // 2 tamanhos × 1 cor × 2 modelagens = 4 (sem Modelagem seriam 2).
  await expect(page.getByText('4 variações (2 × 1 × 2)')).toBeVisible();

  // Pela API, o mesmo produto: o extra vai pelo código e o sufixo do QR é o código.
  const criado = await api.post('/produtos', {
    data: {
      nome: `Peça P14 API ${s}`,
      categoria_id: catId,
      atributos: [],
      fornecedor: null,
      custo_centavos: 1000,
      preco_centavos: 2900,
      skus: ['SLI', 'PLU'].map((valor) => ({
        tamanho: 'M',
        cor: 'Preto',
        estoque_inicial: 1,
        estoque_minimo: 0,
        extras: [{ slug: eixo.slug, valor }],
      })),
    },
  });
  expect(criado.status(), await criado.text()).toBe(201);
  const codigos = ((await criado.json()) as { skus: { codigo: string }[] }).skus.map((k) => k.codigo);
  expect(codigos[0]).toMatch(/-SLI$/);
  expect(codigos[1]).toMatch(/-PLU$/);
});

test('produto legado com porte continua exibindo; produto sem porte não mostra "Sem modelagem"', async ({ page }) => {
  test.setTimeout(90_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const nomeCat = `E2E P14 leg ${s}`;
  const catId = await criarCategoria(api, nomeCat);
  const base = {
    categoria_id: catId,
    atributos: [],
    fornecedor: null,
    custo_centavos: 1000,
    preco_centavos: 2900,
    skus: [{ tamanho: 'M', cor: 'Preto', estoque_inicial: 1, estoque_minimo: 0 }],
  };
  const comPorte = `Legado P14 ${s}`;
  const semPorte = `Novo P14 ${s}`;
  expect((await api.post('/produtos', { data: { ...base, nome: comPorte, porte: 'slim' } })).status()).toBe(201);
  expect((await api.post('/produtos', { data: { ...base, nome: semPorte } })).status()).toBe(201);

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/B8: Produtos abre em Catálogo
  await page.getByLabel('Buscar produto').fill(comPorte);
  await expect(page.getByText(`${nomeCat} · Slim · nº`)).toBeVisible();

  await page.getByLabel('Buscar produto').fill(semPorte);
  await expect(page.getByText(`${nomeCat} · nº`)).toBeVisible();
  await expect(page.getByText('Sem modelagem')).toHaveCount(0);
});
