import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// PR12: o produto só é criado no último passo; com dezenas de variações, recarregar a página não pode perder
// o que já foi digitado. O rascunho vive no aparelho (localStorage), por usuário, e some ao salvar.
// Dados com nome único (L-0025): o teste cria a própria categoria e busca o produto pelo nome.

const continuar = (page: Page) => page.locator('[data-botao="principal"]').click();
const rascunhosNoAparelho = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ailow:rascunho-produto:')).length);

async function abrirNovoProduto(page: Page) {
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await page.getByRole('button', { name: 'Novo produto' }).first().click();
}

test('rascunho: 3 linhas de estoque sobrevivem a recarregar; Continuar restaura; salvar apaga o rascunho', async ({ page }) => {
  test.setTimeout(120_000);
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const nomeCat = `E2E R12 ${sufixo}`;
  const nome = `Peça R12 ${sufixo}`;
  expect((await api.post('/categorias', { data: { nome: nomeCat, atributos: [], tipo: 'produto' } })).status()).toBe(201);

  await abrirNovoProduto(page);
  await page.getByRole('button', { name: nomeCat }).click();
  await continuar(page);
  await page.getByLabel('Nome do modelo').fill(nome);
  await page.getByRole('button', { name: 'Slim' }).click();
  await continuar(page);
  for (const t of ['P', 'M', 'G']) await page.getByRole('button', { name: t, exact: true }).click();
  await continuar(page);
  await page.getByRole('button', { name: 'Preto', exact: true }).click();
  await continuar(page);
  await continuar(page); // grade
  await page.getByLabel('Custo de cada peça').pressSequentially('4500');
  await continuar(page);
  await continuar(page); // preço (markup da empresa já aplicado)

  await expect(page.getByRole('heading', { name: 'Estoque inicial e mínimo' })).toBeVisible();
  const tenho = page.getByLabel('Tenho');
  const minimo = page.getByLabel('Mínimo');
  // índice 0 é o campo "Mesmo valor para todos"; as linhas começam no 1.
  for (const [i, valor] of [['1', '7'], ['2', '8'], ['3', '9']] as const) {
    await tenho.nth(Number(i)).fill(valor);
    await minimo.nth(Number(i)).fill('2');
  }

  // A gravação é atrasada em ~400 ms: espera aparecer no aparelho antes de recarregar.
  await expect.poll(() => rascunhosNoAparelho(page)).toBe(1);
  // O localStorage guarda o JSON como texto: confere o valor lido (parseado), não o texto com aspas escapadas.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const par = Object.entries(localStorage).find(([k]) => k.startsWith('ailow:rascunho-produto:'));
        return par ? par[1] : '';
      }),
    )
    .toContain('"inicial":"9"');

  await page.reload();
  await abrirNovoProduto(page);
  await expect(page.getByText('Você tem um produto começado')).toBeVisible();
  await page.getByRole('button', { name: 'Continuar de onde parou' }).click();

  // Volta direto ao passo salvo, com as 3 linhas.
  await expect(page.getByRole('heading', { name: 'Estoque inicial e mínimo' })).toBeVisible();
  for (const [i, valor] of [['1', '7'], ['2', '8'], ['3', '9']] as const) {
    await expect(page.getByLabel('Tenho').nth(Number(i))).toHaveValue(valor);
    await expect(page.getByLabel('Mínimo').nth(Number(i))).toHaveValue('2');
  }
  // O Voltar continua recuando um passo por vez.
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Por quanto vende?' })).toBeVisible();
  await continuar(page);
  await expect(page.getByLabel('Tenho').nth(1)).toHaveValue('7');

  await page.locator('[data-botao="principal"]').click();
  await expect(page.getByText(/cadastrado/).first()).toBeVisible();
  await expect.poll(() => rascunhosNoAparelho(page)).toBe(0);

  const lista = await api.get(`/produtos?q=${encodeURIComponent(nome)}`);
  const criado = ((await lista.json()) as { produtos: { nome: string; skus: { estoque: number }[] }[] }).produtos.find((p) => p.nome === nome);
  expect(criado, 'produto na API').toBeTruthy();
  expect(criado?.skus.map((s) => s.estoque).sort()).toEqual([7, 8, 9]);

  // Sem rascunho, abrir de novo não oferece nada.
  await page.reload();
  await abrirNovoProduto(page);
  await expect(page.getByRole('heading', { name: 'Que tipo de peça é?' })).toBeVisible();
  await expect(page.getByText('Você tem um produto começado')).toHaveCount(0);
});

test('rascunho: "Começar de novo" apaga o rascunho e Cancelar mantém', async ({ page }) => {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const nomeCat = `E2E R12b ${sufixo}`;
  expect((await api.post('/categorias', { data: { nome: nomeCat, atributos: [], tipo: 'produto' } })).status()).toBe(201);

  await abrirNovoProduto(page);
  await page.getByRole('button', { name: nomeCat }).click();
  await expect.poll(() => rascunhosNoAparelho(page)).toBe(1);

  // Cancelar mantém: voltar para Produtos e reabrir oferece o rascunho.
  await page.locator('[data-botao="secundario"]').click();
  await page.getByRole('button', { name: 'Novo produto' }).first().click();
  await expect(page.getByText('Você tem um produto começado')).toBeVisible();

  await page.getByRole('button', { name: 'Começar de novo' }).click();
  await expect(page.getByText('Você tem um produto começado')).toHaveCount(0);
  await expect.poll(() => rascunhosNoAparelho(page)).toBe(0);
});
