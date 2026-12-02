import { expect, test } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

test('V03: Dono vê Novo produto no centro; cancelar mantém o carrinho', async ({ page }) => {
  const api = await entrarComoDono(page);
  const peca = await criarPeca(api, sufixoUnico(), 5);

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).click();

  const grade = page.locator('[data-grade-acoes]').first();
  await expect(grade.getByRole('button', { name: 'Escanear' })).toBeVisible();
  await expect(grade.getByRole('button', { name: 'Novo produto' })).toBeVisible();
  // D-V3: o Catálogo saiu da grade (agora é a alternância Lista | Catálogo)
  await expect(grade.getByRole('button', { name: 'Todos os produtos' })).toHaveCount(0);

  // Ordem na linha: Escanear · Novo produto · Gerenciar · Finalizar
  const rotulos = await grade.getByRole('button').evaluateAll((els) =>
    els.map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim()),
  );
  expect(rotulos.slice(0, 2)).toEqual(['Escanear', 'Novo produto']);

  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/C1: a Nova venda abre em Catálogo
  await page.getByLabel('Buscar').fill(peca.codigo);
  await page.locator('[data-toque="peca"]', { hasText: peca.codigo }).click();
  await expect(page.getByTestId('barra-carrinho')).toBeVisible();
  await expect(page.locator('[data-qtd-carrinho]')).toHaveText('1');

  await page.getByRole('button', { name: 'Novo produto' }).click();
  await expect(page.getByRole('heading', { name: 'Novo produto' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Que tipo de peça é?' })).toBeVisible();

  await page.getByRole('button', { name: /Voltar/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Nova venda' })).toBeVisible();
  // Carrinho vive em Vendas: a barra com badge "1" prova que os itens sobreviveram ao assistente.
  const barra = page.getByTestId('barra-carrinho');
  await expect(barra).toBeVisible();
  await expect(barra).toContainText('1');
});

test('V03: Vendedor não vê Novo produto na venda', async ({ page }) => {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const nome = `Ana E2E ${sufixo}`;
  const criado = await api.post('/usuarios', { data: { nome, pin: '1357' } });
  expect(criado.status()).toBe(201);
  await api.post('/acesso/sair');

  await page.goto('/');
  await expect(page.getByText('Quem está usando?')).toBeVisible();
  await page.getByRole('button', { name: new RegExp(nome) }).click();
  for (const d of '1357') await page.getByRole('button', { name: d, exact: true }).click();
  await expect(page.getByText('O que vamos fazer?')).toBeVisible();

  await page.getByRole('button', { name: 'Vendas' }).click();
  await expect(page.getByRole('button', { name: 'Escanear' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Catálogo' })).toBeAttached();
  await expect(page.getByRole('button', { name: 'Novo produto' })).toHaveCount(0);
});
