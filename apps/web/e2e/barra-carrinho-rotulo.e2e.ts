import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// SV1 · pendência da S29 (plano aprimoramentos-geral-2026-12-01): a barra do carrinho é a mesma na venda e no pedido de
// compra, mas o nome acessível dizia "venda" também na compra. No Novo pedido: região "Carrinho do pedido" e botão
// "Pedido com N itens"; na Nova venda continua "Carrinho da venda" / "Carrinho com N itens". Dados com nome único (L-0025/L-0054).
test.use({ hasTouch: true });

const principal = (page: Page) => page.locator('[data-botao="principal"]');

async function criarCenario(api: APIRequestContext, s: string) {
  const nomeCat = `E2E SV1 ${s}`;
  const nomeProduto = `Peça SV1 ${s}`;
  const cat = await api.post('/categorias', { data: { nome: nomeCat, atributos: [], tipo: 'produto' } });
  expect(cat.status(), await cat.text()).toBe(201);
  const catId = ((await cat.json()) as { id: string }).id;
  const prod = await api.post('/produtos', {
    data: {
      nome: nomeProduto,
      categoria_id: catId,
      atributos: [],
      fornecedor: null,
      custo_centavos: 4000,
      preco_centavos: 9900,
      skus: [{ tamanho: 'P', cor: 'Preto', estoque_inicial: 5, estoque_minimo: 0 }],
    },
  });
  expect(prod.status(), await prod.text()).toBe(201);
  return { nomeCat, nomeProduto };
}

async function adicionarPeloCatalogo(page: Page, nomeCat: string, nomeProduto: string) {
  const catalogo = page.locator('[data-wizard-catalogo]');
  await expect(catalogo).toHaveAttribute('data-wizard-catalogo', 'categoria');
  await catalogo.getByRole('button', { name: nomeCat }).click();
  await catalogo.getByRole('button', { name: nomeProduto }).click();
  await catalogo.getByRole('button', { name: 'P', exact: true }).click();
  await catalogo.getByRole('button', { name: /^Preto/ }).click();
  await expect(page.getByTestId('barra-carrinho')).toBeVisible();
}

test('SV1: no Novo pedido a barra se chama "Carrinho do pedido" e o botão "Pedido com 1 item"', async ({ page }) => {
  test.setTimeout(90_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const { nomeCat, nomeProduto } = await criarCenario(api, s);
  const nomeForn = `Forn SV1 ${s}`;
  const f = await api.post('/fornecedores', { data: { nome: nomeForn, whatsapp: `1198${s.slice(0, 7)}`, cnpj: null } });
  expect(f.status(), 'fornecedor de apoio').toBe(201);

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Compras' }).first().click();
  await page.getByRole('button', { name: /Pedidos/ }).first().click();
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.getByLabel('Buscar fornecedor').fill(nomeForn);
  await page.getByRole('button', { name: nomeForn }).click();
  await principal(page).click();
  await expect(page.getByRole('heading', { name: 'Quais peças?', level: 2 })).toBeVisible();

  await adicionarPeloCatalogo(page, nomeCat, nomeProduto);
  await expect(page.getByRole('navigation', { name: 'Carrinho do pedido' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Pedido com 1 item\b/ })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Carrinho da venda' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Carrinho com/ })).toHaveCount(0);
});

test('SV1: na Nova venda a barra continua "Carrinho da venda" e o botão "Carrinho com 1 item"', async ({ page }) => {
  test.setTimeout(90_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const { nomeCat, nomeProduto } = await criarCenario(api, s);

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).click();
  await expect(page.getByRole('radio', { name: 'Catálogo' })).toBeChecked();
  await adicionarPeloCatalogo(page, nomeCat, nomeProduto);
  await expect(page.getByRole('navigation', { name: 'Carrinho da venda' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Carrinho com 1 item\b/ })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Carrinho do pedido' })).toHaveCount(0);
});
