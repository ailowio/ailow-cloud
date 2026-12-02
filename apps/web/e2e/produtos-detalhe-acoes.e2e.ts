import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// PR01 (plano "Aprimoramentos produtos 01/12"): no detalhe do produto, as ações do Dono ficam logo abaixo do
// nome/preço e "Chegou mercadoria"/"Ajustar estoque" abrem um seletor de variação VISÍVEL (não um aviso perdido
// no alto da lista). Evidência do navegador real (360×640) e da API (saldo), nunca de constantes (L-0017).

interface SkuApi {
  id: string;
  codigo: string;
  tamanho: string;
  cor: string;
  estoque: number;
}
interface ProdutoApi {
  id: string;
  nome: string;
  skus: SkuApi[];
}

const TAMANHOS = ['P', 'M', 'G', 'GG'];
const CORES = ['Preto', 'Vinho', 'Azul', 'Verde', 'Bege', 'Rosa'];

async function criarProduto(api: APIRequestContext, sufixo: string, variacoes: 'muitas' | 'uma'): Promise<{ nome: string; id: string }> {
  const cat = await api.post('/categorias', { data: { nome: `E2E PR01 ${sufixo}`, atributos: [], tipo: 'produto' } });
  expect(cat.status(), 'categoria').toBe(201);
  const { id: categoria_id } = (await cat.json()) as { id: string };
  const nome = `Peça PR01 ${sufixo}`;
  const skus =
    variacoes === 'uma'
      ? [{ tamanho: 'M', cor: 'Preto', estoque_inicial: 5, estoque_minimo: 0 }]
      : TAMANHOS.flatMap((tamanho) => CORES.map((cor) => ({ tamanho, cor, estoque_inicial: 5, estoque_minimo: 0 })));
  const r = await api.post('/produtos', {
    data: { nome, categoria_id, porte: 'slim', atributos: [], fornecedor: null, custo_centavos: 4000, preco_centavos: 9900, skus },
  });
  expect(r.status(), 'produto').toBe(201);
  const { id } = (await r.json()) as { id: string };
  return { nome, id };
}

async function doApi(api: APIRequestContext, nome: string): Promise<ProdutoApi> {
  const r = await api.get(`/produtos?q=${encodeURIComponent(nome)}`);
  expect(r.ok(), 'lista de produtos').toBe(true);
  const achado = ((await r.json()) as { produtos: ProdutoApi[] }).produtos.find((p) => p.nome === nome);
  expect(achado, 'produto do teste na lista').toBeTruthy();
  return achado as ProdutoApi;
}

async function abrirDetalhe(page: Page, nome: string, tema: 'dark' | 'light'): Promise<Locator> {
  await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/B8: Produtos abre em Catálogo
  await page.getByLabel('Buscar produto').fill(nome);
  await page.locator('.ailow-cartao', { hasText: nome }).first().click();
  const dialogo = page.getByRole('dialog', { name: 'Produto', exact: true });
  await expect(dialogo.locator('[data-detalhe-produto]')).toBeVisible();
  await page.waitForTimeout(400); // fim da animação do pop-up
  return dialogo;
}

/** A caixa do elemento está inteira dentro da janela (sem rolar). */
async function dentroDaJanela(page: Page, alvo: Locator, rotulo: string) {
  const c = await alvo.boundingBox();
  expect(c, rotulo).not.toBeNull();
  const { width, height } = page.viewportSize() as { width: number; height: number };
  const caixa = c as { x: number; y: number; width: number; height: number };
  expect(caixa.x, `${rotulo}: esquerda`).toBeGreaterThanOrEqual(0);
  expect(caixa.y, `${rotulo}: topo`).toBeGreaterThanOrEqual(0);
  expect(caixa.x + caixa.width, `${rotulo}: direita`).toBeLessThanOrEqual(width);
  expect(caixa.y + caixa.height, `${rotulo}: base`).toBeLessThanOrEqual(height);
}

for (const tema of ['dark', 'light'] as const) {
  test(`Detalhe com 24 variações (tema ${tema}): ações visíveis sem rolar; Ajustar e Chegou abrem o seletor na janela e lançam +1`, async ({ page }, info) => {
    const api = await entrarComoDono(page);
    const { nome } = await criarProduto(api, sufixoUnico(), 'muitas');
    const dialogo = await abrirDetalhe(page, nome, tema);
    const antes = await doApi(api, nome);
    expect(antes.skus.length).toBe(24);

    // Ações logo abaixo do nome/preço: todas na janela sem rolar, e antes da primeira variação.
    const grade = dialogo.locator('[data-grade-acoes]');
    for (const rotulo of ['Editar', 'Chegou mercadoria', 'Ajustar estoque', 'Arquivar']) {
      await dentroDaJanela(page, grade.getByRole('button', { name: rotulo }), `ação ${rotulo}`);
    }
    const baseGrade = (await grade.boundingBox())!.y;
    const primeiraVariacao = (await dialogo.locator('[data-sku-codigo]').first().boundingBox())!.y;
    expect(baseGrade, 'ações acima da lista de variações').toBeLessThan(primeiraVariacao);

    // 1) Ajustar estoque: seletor visível, busca por tamanho/cor, folha já em "Ajustar para mais".
    await grade.getByRole('button', { name: 'Ajustar estoque' }).click();
    const seletor = page.getByRole('dialog', { name: 'Qual variação?', exact: true });
    await expect(seletor).toBeVisible();
    await page.waitForTimeout(400);
    await dentroDaJanela(page, seletor, 'seletor');
    await page.screenshot({ path: `${process.env.PR01_SHOTS ?? info.outputDir}/seletor-${tema}.png` });
    const campo = seletor.getByLabel('Buscar variação');
    await dentroDaJanela(page, campo, 'busca do seletor');
    await campo.fill('gg vinho');
    const linhas = seletor.locator('[data-sku-codigo]');
    await expect(linhas).toHaveCount(1);
    const alvo = antes.skus.find((s) => s.tamanho === 'GG' && s.cor === 'Vinho') as SkuApi;
    await expect(linhas.first()).toHaveAttribute('data-sku-codigo', alvo.codigo);
    expect(
      await page.evaluate(() => {
        const m = document.querySelector('.mantine-Modal-body') as HTMLElement;
        return document.documentElement.scrollWidth - document.documentElement.clientWidth + (m.scrollWidth - m.clientWidth);
      }),
      'sem rolagem horizontal',
    ).toBe(0);
    await linhas.first().click();

    const folha = page.getByRole('dialog', { name: 'Peça', exact: true });
    await expect(folha).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Ajustar para mais (+)' })).toHaveAttribute('aria-pressed', 'true');
    await folha.getByLabel('Quantas peças?').fill('1');
    await folha.getByLabel('Motivo').fill('Contagem');
    await folha.getByRole('button', { name: 'Registrar' }).click();
    await expect.poll(async () => (await doApi(api, nome)).skus.find((s) => s.id === alvo.id)?.estoque).toBe(alvo.estoque + 1);
    await folha.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(folha).toBeHidden();
    // Ao fechar a folha a pessoa volta ao seletor (pode lançar em outra variação); fecha pelo X.
    await expect(seletor).toBeVisible();
    await seletor.getByRole('button', { name: 'Fechar' }).click();
    await expect(seletor).toBeHidden();

    // 2) Chegou mercadoria: mesmo caminho, folha em "Chegou mercadoria".
    await grade.getByRole('button', { name: 'Chegou mercadoria' }).click();
    await expect(seletor).toBeVisible();
    await page.waitForTimeout(400);
    await dentroDaJanela(page, seletor, 'seletor (chegou)');
    await seletor.getByLabel('Buscar variação').fill('p bege');
    const alvo2 = antes.skus.find((s) => s.tamanho === 'P' && s.cor === 'Bege') as SkuApi;
    await seletor.locator(`[data-sku-codigo="${alvo2.codigo}"]`).click();
    await expect(folha).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Chegou mercadoria (+)' })).toHaveAttribute('aria-pressed', 'true');
    await folha.getByLabel('Quantas peças?').fill('1');
    await folha.getByLabel('Motivo').fill('Reposição');
    await folha.getByRole('button', { name: 'Registrar' }).click();
    await expect.poll(async () => (await doApi(api, nome)).skus.find((s) => s.id === alvo2.id)?.estoque).toBe(alvo2.estoque + 1);
  });
}

test('Detalhe com 1 variação: Ajustar estoque abre a folha direto, sem seletor', async ({ page }) => {
  const api = await entrarComoDono(page);
  const { nome } = await criarProduto(api, sufixoUnico(), 'uma');
  const dialogo = await abrirDetalhe(page, nome, 'dark');
  await dialogo.getByRole('button', { name: 'Ajustar estoque' }).click();
  const folha = page.getByRole('dialog', { name: 'Peça', exact: true });
  await expect(folha).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Qual variação?', exact: true })).toHaveCount(0);
  await expect(folha.getByRole('button', { name: 'Ajustar para mais (+)' })).toHaveAttribute('aria-pressed', 'true');
});
