import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// PR13 (plano Aprimoramentos produtos 01/12): categoria sem ficha (ex.: "Sutiã" recém-criada) ganha, no passo
// "Nome e porte", o atalho "Acrescentar características"; grava na categoria pela API e o passo "O que ela tem?"
// passa a existir com a característica já marcada. Dados com nome único (L-0025).

const continuar = (page: Page) => page.locator('[data-botao="principal"]').click();

interface CategoriaApi {
  id: string;
  nome: string;
  atributos: string[];
}
interface ProdutoApi {
  nome: string;
  atributos: string[];
}

test('categoria sem ficha: acrescentar "Bojo" grava na categoria, aparece marcado e o produto sai com o atributo', async ({ page }) => {
  test.setTimeout(120_000);
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const nomeCat = `E2E R13 ${sufixo}`;
  const nome = `Peça R13 ${sufixo}`;
  expect((await api.post('/categorias', { data: { nome: nomeCat, atributos: [], tipo: 'produto' } })).status()).toBe(201);

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await page.getByRole('button', { name: 'Novo produto' }).first().click();
  await page.getByRole('button', { name: nomeCat }).click();
  await continuar(page);

  await expect(page.getByRole('heading', { name: 'Nome e porte' })).toBeVisible();
  await expect(page.getByText('Características como renda ou bojo ajudam a achar a peça; não geram variações.')).toBeVisible();
  await page.getByLabel('Nome do modelo').fill(nome);
  await page.getByRole('button', { name: 'Slim' }).click();
  await page.getByRole('button', { name: /Acrescentar características/ }).click();
  await page.getByLabel('Nova característica').fill('Bojo');
  await page.getByRole('button', { name: 'Acrescentar', exact: true }).click();

  // Gravou na categoria (conferido pela API, não pela tela).
  await expect
    .poll(async () => {
      const r = await api.get('/categorias?tipo=produto');
      const cat = ((await r.json()) as { categorias: CategoriaApi[] }).categorias.find((c) => c.nome === nomeCat);
      return cat?.atributos ?? [];
    })
    .toEqual(['Bojo']);

  // A ficha deixou de estar vazia: o atalho some e o passo "O que ela tem?" existe, com "Bojo" ligado.
  await expect(page.getByRole('button', { name: /Acrescentar características/ })).toHaveCount(0);
  await continuar(page);
  await expect(page.getByRole('heading', { name: 'O que ela tem?' })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Bojo' })).toBeChecked();
  await continuar(page);

  await page.getByRole('button', { name: 'P', exact: true }).click();
  await continuar(page);
  await page.getByRole('button', { name: 'Preto', exact: true }).click();
  await continuar(page);
  await continuar(page); // grade
  await page.getByLabel('Custo de cada peça').pressSequentially('4500');
  await continuar(page);
  await page.getByLabel('Preço de venda').fill('');
  await page.getByLabel('Preço de venda').pressSequentially('9000');
  await continuar(page);
  // índice 0 é o campo "Mesmo valor para todos"; a linha do único SKU (P, Preto) é a 1.
  await page.getByLabel('Tenho').nth(1).fill('2');
  await page.getByLabel('Mínimo').nth(1).fill('1');
  await page.locator('[data-botao="principal"]').click();
  await expect(page.getByText(/cadastrado/).first()).toBeVisible();

  const lista = await api.get(`/produtos?q=${encodeURIComponent(nome)}`);
  const criado = ((await lista.json()) as { produtos: ProdutoApi[] }).produtos.find((p) => p.nome === nome);
  expect(criado, 'produto na API').toBeTruthy();
  expect(criado?.atributos).toEqual(['Bojo']);
});

test('característica repetida não grava e o passo "O que ela tem?" continua ausente', async ({ page }) => {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const nomeCat = `E2E R13r ${sufixo}`;
  expect((await api.post('/categorias', { data: { nome: nomeCat, atributos: [], tipo: 'produto' } })).status()).toBe(201);

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await page.getByRole('button', { name: 'Novo produto' }).first().click();
  await page.getByRole('button', { name: nomeCat }).click();
  await continuar(page);
  await page.getByRole('button', { name: /Acrescentar características/ }).click();
  await page.getByLabel('Nova característica').fill('   ');
  await page.getByRole('button', { name: 'Acrescentar', exact: true }).click();
  await expect(page.getByText('Escreva a característica (ex.: renda).')).toBeVisible();
  const r = await api.get('/categorias?tipo=produto');
  const cat = ((await r.json()) as { categorias: CategoriaApi[] }).categorias.find((c) => c.nome === nomeCat);
  expect(cat?.atributos).toEqual([]);
});
