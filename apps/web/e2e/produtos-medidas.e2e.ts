import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// PR16 / D-P3 (plano "Aprimoramentos produtos 01/12"): tabela de medidas consultável.
// Dono edita pela aba "Medidas" de Gerenciar produtos; Dono e Vendedor consultam no detalhe do produto;
// sem medidas, o botão não aparece. 360×640 nos 2 temas, a PÁGINA nunca rola na horizontal.
// A tabela de medidas é uma por empresa: este arquivo é o único que a grava (workers: 1).
// SHOTS_DIR (opcional) guarda os screenshots.

interface Item {
  tamanho: string;
  medida: string;
  min_cm: number;
  max_cm: number;
}

async function foto(page: Page, nome: string) {
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${nome}.png` });
}

async function gravar(api: APIRequestContext, itens: Item[]) {
  const r = await api.put('/produtos/medidas-tamanho', { data: { itens } });
  expect(r.status(), 'PUT medidas').toBe(200);
}

async function lerItens(api: APIRequestContext): Promise<Item[]> {
  const r = await api.get('/produtos/medidas-tamanho');
  expect(r.ok(), 'GET medidas').toBe(true);
  return ((await r.json()) as { itens: Item[] }).itens;
}

async function criarProduto(api: APIRequestContext, sufixo: string): Promise<string> {
  const cat = await api.post('/categorias', { data: { nome: `E2E PR16 ${sufixo}`, atributos: [], tipo: 'produto' } });
  expect(cat.status(), 'categoria').toBe(201);
  const { id: categoria_id } = (await cat.json()) as { id: string };
  const nome = `Peça PR16 ${sufixo}`;
  const r = await api.post('/produtos', {
    data: {
      nome,
      categoria_id,
      porte: 'slim',
      atributos: [],
      fornecedor: null,
      custo_centavos: 4000,
      preco_centavos: 9900,
      skus: [{ tamanho: 'M', cor: 'Preto', estoque_inicial: 5, estoque_minimo: 0 }],
    },
  });
  expect(r.status(), 'produto').toBe(201);
  return nome;
}

async function abrirDetalhe(page: Page, nome: string) {
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/B8: Produtos abre em Catálogo
  await page.getByLabel('Buscar produto').fill(nome);
  await page.locator('.ailow-cartao', { hasText: nome }).first().click();
  const dialogo = page.getByRole('dialog', { name: 'Produto', exact: true });
  await expect(dialogo.locator('[data-detalhe-produto]')).toBeVisible();
  await page.waitForTimeout(400);
  return dialogo;
}

const rolagemHorizontalDaPagina = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe.configure({ mode: 'serial' });

for (const tema of ['dark', 'light'] as const) {
  test(`Dono grava a tabela pela aba Medidas e a faixa editada aparece no detalhe (tema ${tema})`, async ({ page }) => {
    const api = await entrarComoDono(page);
    const sufixo = sufixoUnico();
    const nome = await criarProduto(api, sufixo);
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);

    // Sem medidas, o botão não aparece no detalhe.
    await gravar(api, []);
    let detalhe = await abrirDetalhe(page, nome);
    await expect(detalhe.getByText('5 peças · 1 variação')).toBeVisible();
    await expect(detalhe.getByRole('button', { name: 'Tabela de medidas' })).toHaveCount(0);
    await page.goBack();
    await expect(page.getByRole('dialog')).toBeHidden();

    // Dono edita pela aba Medidas de Gerenciar produtos: começa com Q8 (só busto) e acrescenta Q9.
    await gravar(api, [{ tamanho: 'Q8', medida: 'busto', min_cm: 70, max_cm: 75 }]);
    await page.getByRole('button', { name: 'Gerenciar produtos' }).click();
    await page.getByRole('dialog').getByText('Medidas', { exact: true }).first().click();
    const pop = page.getByRole('dialog', { name: 'Medidas', exact: true });
    await expect(pop).toBeVisible();
    const q8 = pop.locator('[data-medida-tamanho="Q8"]');
    await expect(q8).toBeVisible();
    await foto(page, `pr16-aba-medidas-topo-${tema}`);
    // As 5 abas cabem: nenhum rótulo cortado.
    const abasCortadas = await page.evaluate(() =>
      [...document.querySelectorAll('.mantine-Modal-body .mantine-SegmentedControl-label')].filter((l) => l.scrollWidth > l.clientWidth).map((l) => l.textContent),
    );
    expect(abasCortadas, 'rótulos de aba cortados').toEqual([]);
    // Cada aba inteira dentro do pop-up (o contêiner pode recortar sem estourar scrollWidth do rótulo).
    const foraDoPopup = await page.evaluate(() => {
      const corpo = (document.querySelector('.mantine-Modal-body') as HTMLElement).getBoundingClientRect();
      return [...document.querySelectorAll('.mantine-Modal-body .mantine-SegmentedControl-label')]
        .filter((l) => {
          const r = l.getBoundingClientRect();
          return r.left < corpo.left - 1 || r.right > corpo.right + 1;
        })
        .map((l) => l.textContent);
    });
    expect(foraDoPopup, 'abas fora do pop-up').toEqual([]);
    await expect(q8.getByLabel('Busto mínimo (cm)', { exact: true })).toHaveValue('70');

    await pop.getByLabel('Novo tamanho').fill('q9');
    await pop.getByRole('button', { name: 'Adicionar tamanho' }).click();
    const q9 = pop.locator('[data-medida-tamanho="Q9"]');
    await expect(q9).toBeVisible();
    await q9.getByLabel('Busto mínimo (cm)', { exact: true }).fill('77');
    await q9.getByLabel('Busto máximo (cm)', { exact: true }).fill('82');
    await q9.getByLabel('Quadril mínimo (cm)', { exact: true }).fill('100');
    await q9.getByLabel('Quadril máximo (cm)', { exact: true }).fill('104');
    await q8.getByLabel('Busto máximo (cm)', { exact: true }).fill('76');
    expect(await rolagemHorizontalDaPagina(page), 'página sem rolagem horizontal na aba').toBe(0);
    await foto(page, `pr16-aba-medidas-${tema}`);
    await pop.getByRole('button', { name: 'Salvar medidas' }).click();
    await expect
      .poll(async () => (await lerItens(api)).find((i) => i.tamanho === 'Q9' && i.medida === 'quadril')?.max_cm)
      .toBe(104);
    const itens = await lerItens(api);
    expect(itens.find((i) => i.tamanho === 'Q9' && i.medida === 'busto')).toMatchObject({ min_cm: 77, max_cm: 82 });
    expect(itens.find((i) => i.tamanho === 'Q8' && i.medida === 'busto')).toMatchObject({ min_cm: 70, max_cm: 76 });
    await page.goBack();
    await expect(page.getByRole('dialog')).toBeHidden();

    // Erro da API vira toast: mínimo maior que o máximo.
    await page.getByRole('button', { name: 'Gerenciar produtos' }).click();
    await page.getByRole('dialog').getByText('Medidas', { exact: true }).first().click();
    const pop2 = page.getByRole('dialog', { name: 'Medidas', exact: true });
    const q9b = pop2.locator('[data-medida-tamanho="Q9"]');
    await q9b.getByLabel('Busto mínimo (cm)', { exact: true }).fill('90');
    await pop2.getByRole('button', { name: 'Salvar medidas' }).click();
    await expect(page.locator('.mantine-Notifications-notification').filter({ hasText: /mínimo|máximo/i })).toBeVisible();
    expect((await lerItens(api)).find((i) => i.tamanho === 'Q9' && i.medida === 'busto')?.min_cm, 'nada gravado').toBe(77);
    await page.goBack();
    await expect(page.getByRole('dialog')).toBeHidden();

    // No detalhe: botão, tabela com a faixa editada, "—" nas células vazias, notas, 360 px sem rolar a página.
    detalhe = await abrirDetalhe(page, nome);
    await detalhe.getByRole('button', { name: 'Tabela de medidas' }).click();
    const tabela = page.getByRole('dialog', { name: 'Tabela de medidas', exact: true });
    await expect(tabela).toBeVisible();
    await page.waitForTimeout(400);
    const corpo = tabela.locator('[data-tabela-medidas]');
    await expect(corpo.getByRole('columnheader', { name: 'Embaixo do busto' })).toBeVisible();
    await expect(corpo.getByRole('columnheader', { name: 'Busto*' })).toBeVisible();
    await expect(corpo.getByRole('columnheader', { name: 'Cintura' })).toBeVisible();
    await expect(corpo.getByRole('columnheader', { name: 'Quadril' })).toBeVisible();
    const l9 = corpo.getByRole('row', { name: /^Q9/ });
    await expect(l9).toContainText('77 a 82');
    await expect(l9).toContainText('100 a 104');
    await expect(l9).toContainText('—');
    await expect(corpo.getByRole('row', { name: /^Q8/ })).toContainText('70 a 76');
    // Ordem gravada: Q8 antes de Q9.
    const tamanhos = await corpo.locator('tbody th').allTextContents();
    expect(tamanhos.indexOf('Q8')).toBeGreaterThanOrEqual(0);
    expect(tamanhos.indexOf('Q8')).toBeLessThan(tamanhos.indexOf('Q9'));
    await expect(tabela.getByText('*Busto sobre os seios')).toBeVisible();
    await expect(tabela.getByText('medidas em cm', { exact: false })).toBeVisible();
    expect(await rolagemHorizontalDaPagina(page), 'página sem rolagem horizontal no detalhe').toBe(0);
    const modalCorpo = await page.evaluate(() => {
      const m = document.querySelector('.mantine-Modal-body') as HTMLElement;
      return m.scrollWidth - m.clientWidth;
    });
    expect(modalCorpo, 'o pop-up não rola na horizontal (só a tabela, dentro do contêiner)').toBe(0);
    await foto(page, `pr16-tabela-detalhe-${tema}`);
  });
}

test('Vendedor vê o botão e a tabela no detalhe, e não vê Gerenciar produtos', async ({ page }) => {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const nome = await criarProduto(api, sufixo);
  await gravar(api, [{ tamanho: 'Q7', medida: 'cintura', min_cm: 60, max_cm: 65 }]);
  const pin = '2468';
  const criado = await api.post('/usuarios', { data: { nome: `Vend PR16 ${sufixo}`, pin } });
  expect(criado.status(), 'vendedor criado').toBe(201);
  const { id: usuario_id } = (await criado.json()) as { id: string };
  expect((await api.post('/acesso/pin', { data: { usuario_id, pin } })).status()).toBe(200);
  const detalhe = await abrirDetalhe(page, nome);
  await detalhe.getByRole('button', { name: 'Tabela de medidas' }).click();
  const tabela = page.getByRole('dialog', { name: 'Tabela de medidas', exact: true });
  await expect(tabela.getByRole('row', { name: /^Q7/ })).toContainText('60 a 65');
  expect(await rolagemHorizontalDaPagina(page)).toBe(0);
  await foto(page, 'pr16-tabela-vendedor');
  await page.goBack();
  await page.goBack();
  await expect(page.getByLabel('Buscar produto')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gerenciar produtos' })).toHaveCount(0);
});
