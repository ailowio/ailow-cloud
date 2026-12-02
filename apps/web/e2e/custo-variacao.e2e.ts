import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// PR15 / D-P2 (plano Aprimoramentos produtos 01/12): custo geral + custo por variação.
// 4 variações (P/M × Preto/Nude), 1 com custo diferente => a API grava só essa; editar depois no detalhe muda;
// o Vendedor não vê custo em lugar nenhum (RF-PRO-07). Provas vêm da API (L-0017); nomes únicos (L-0025).

interface SkuApi {
  id: string;
  tamanho: string;
  cor: string;
  custo_centavos?: number | null;
  custo_efetivo_centavos?: number;
}
interface ProdutoApi {
  nome: string;
  custo_centavos?: number;
  skus: SkuApi[];
}

const continuar = (page: Page) => page.locator('[data-botao="principal"]').click();

async function produtoNaApi(api: APIRequestContext, nome: string): Promise<ProdutoApi> {
  const r = await api.get(`/produtos?q=${encodeURIComponent(nome)}`);
  const { produtos } = (await r.json()) as { produtos: ProdutoApi[] };
  const p = produtos.find((x) => x.nome === nome);
  expect(p, 'produto na API').toBeTruthy();
  return p as ProdutoApi;
}

const chave = (s: SkuApi) => `${s.tamanho}|${s.cor}`;

test('custo geral + 1 variação com custo diferente: a API grava só essa; editar depois muda; Vendedor não vê custo', async ({ page }) => {
  test.setTimeout(180_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const nomeCat = `E2E P15 ${s}`;
  expect((await api.post('/categorias', { data: { nome: nomeCat, atributos: [], tipo: 'produto' } })).status()).toBe(201);
  const nome = `Peça P15 ${s}`;

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await page.getByRole('button', { name: 'Novo produto' }).first().click();
  await page.getByRole('button', { name: nomeCat }).click();
  await continuar(page);
  await page.getByLabel('Nome do modelo').fill(nome);
  await continuar(page);
  for (const t of ['P', 'M']) await page.getByRole('button', { name: t, exact: true }).click();
  await continuar(page);
  for (const c of ['Preto', 'Nude']) await page.getByRole('button', { name: c, exact: true }).click();
  await continuar(page);
  await expect(page.locator('[data-assistente]')).toContainText('4 variações');
  await continuar(page);

  // Quanto custou?: geral 45,00 e só P · Preto com 50,00.
  await expect(page.getByRole('heading', { name: 'Quanto custou?' })).toBeVisible();
  await page.getByLabel('Custo de cada peça').pressSequentially('4500');
  await page.getByRole('button', { name: /Custos diferentes por variação/ }).click();
  await expect(page.getByText('Preço e markup continuam calculados sobre o custo geral.')).toBeVisible();
  await page.getByLabel('Custo P · Preto', { exact: true }).pressSequentially('5000');
  await expect(page.getByLabel('Custo P · Preto', { exact: true })).toHaveValue('50,00');
  await expect(page.getByRole('button', { name: 'Custos diferentes por variação (1)' })).toBeVisible();
  await continuar(page);

  await expect(page.getByRole('heading', { name: 'Por quanto vende?' })).toBeVisible();
  await page.getByLabel('Preço de venda').fill('');
  await page.getByLabel('Preço de venda').pressSequentially('9000');
  await continuar(page);

  await expect(page.getByRole('heading', { name: 'Estoque inicial e mínimo' })).toBeVisible();
  await page.getByLabel('Tenho').first().fill('5');
  await page.getByLabel('Mínimo').first().fill('1');
  await page.getByRole('button', { name: 'Aplicar a todos' }).click();
  await continuar(page);
  await expect(page.getByText(/cadastrado/).first()).toBeVisible();

  // A API gravou só a variação diferente; as outras herdam o geral.
  const criado = await produtoNaApi(api, nome);
  expect(criado.custo_centavos).toBe(4500);
  const por = new Map(criado.skus.map((k) => [chave(k), k]));
  expect(por.get('P|Preto')?.custo_centavos).toBe(5000);
  expect(por.get('P|Preto')?.custo_efetivo_centavos).toBe(5000);
  for (const k of ['P|Nude', 'M|Preto', 'M|Nude']) {
    expect(por.get(k)?.custo_centavos, `${k} herda`).toBeNull();
    expect(por.get(k)?.custo_efetivo_centavos, `${k} efetivo`).toBe(4500);
  }

  // Detalhe do produto (Dono): editar o custo de UMA variação pela folha da peça.
  await page.goto('/');
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/B8: Produtos abre em Catálogo
  await page.getByLabel('Buscar produto').fill(nome);
  await page.getByText(nome, { exact: true }).first().click();
  await page.locator('[data-sku-codigo]').filter({ hasText: 'M · Nude' }).click();
  await page.getByLabel('Custo desta variação', { exact: true }).pressSequentially('3000');
  await page.getByRole('button', { name: 'Salvar custo' }).click();
  await expect(page.getByText('Custo da variação salvo').first()).toBeVisible();

  const editado = await produtoNaApi(api, nome);
  const mn = editado.skus.find((k) => chave(k) === 'M|Nude');
  expect(mn?.custo_centavos).toBe(3000);
  expect(editado.skus.find((k) => chave(k) === 'P|Preto')?.custo_centavos, 'a outra não mudou').toBe(5000);

  // "Voltar ao custo geral" devolve a herança (null).
  await page.getByRole('button', { name: 'Voltar ao custo geral' }).click();
  await expect(page.getByText('Voltou ao custo geral').first()).toBeVisible();
  const voltou = await produtoNaApi(api, nome);
  const volta = voltou.skus.find((k) => chave(k) === 'M|Nude');
  expect(volta?.custo_centavos).toBeNull();
  expect(volta?.custo_efetivo_centavos).toBe(4500);

  // Vendedor: nenhuma chave de custo na API e nada de "custo" no detalhe.
  const pin = '2468';
  const vend = await api.post('/usuarios', { data: { nome: `Vend P15 ${s}`, pin } });
  expect(vend.status(), 'vendedor criado').toBe(201);
  const { id: usuario_id } = (await vend.json()) as { id: string };
  expect((await api.post('/acesso/pin', { data: { usuario_id, pin } })).status(), 'sessão do vendedor').toBe(200);
  const pelaApi = await produtoNaApi(api, nome);
  expect(JSON.stringify(pelaApi)).not.toMatch(/custo/);
  await page.goto('/');
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/B8: Produtos abre em Catálogo
  await page.getByLabel('Buscar produto').fill(nome);
  await page.getByText(nome, { exact: true }).first().click();
  await expect(page.locator(`[data-detalhe-produto]`)).toBeVisible();
  await expect(page.locator('[data-detalhe-produto]')).not.toContainText(/custo/i);
});
