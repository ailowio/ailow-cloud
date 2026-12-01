import { type APIRequestContext, expect, test } from '@playwright/test';
import { abrirInicio, entrarComoDono } from './apoio';

// PR09 (plano "Aprimoramentos produtos 01/12"): a visão Catálogo de Produtos navega como a Nova venda:
// categorias em widgets -> produtos da categoria -> detalhe. Voltar (seta e Voltar do sistema) recua um nível.
// Dados com nome único (L-0025). 360×640, 2 temas (L-0015).

const pasta = process.env.PR09_SHOTS;

const sufixoUnico = () => Math.random().toString(36).slice(2, 8);
const letras = (s: string) => s.replace(/[^a-z]/gi, 'q');

async function montar(api: APIRequestContext, sufixo: string) {
  const categoria = async (nome: string) => {
    const r = await api.post('/categorias', { data: { nome, atributos: [], tipo: 'produto' } });
    expect(r.status(), `categoria ${nome}`).toBe(201);
    return ((await r.json()) as { id: string }).id;
  };
  const nomeA = `E2E Wiz A ${letras(sufixo)}`;
  const nomeB = `E2E Wiz B ${letras(sufixo)}`;
  const catA = await categoria(nomeA);
  const catB = await categoria(nomeB);
  const produto = async (nome: string, categoria_id: string) => {
    const r = await api.post('/produtos', {
      data: {
        nome,
        categoria_id,
        porte: 'slim',
        atributos: [],
        fornecedor: null,
        custo_centavos: 4000,
        preco_centavos: 9900,
        skus: [{ tamanho: 'M', cor: 'Preto', estoque_inicial: 3, estoque_minimo: 0 }],
      },
    });
    expect(r.status(), `produto ${nome}`).toBe(201);
    return nome;
  };
  return {
    nomeA,
    nomeB,
    a1: await produto(`Wiz A1 ${sufixo}`, catA),
    a2: await produto(`Wiz A2 ${sufixo}`, catA),
    b1: await produto(`Wiz B1 ${sufixo}`, catB),
  };
}

for (const tema of ['dark', 'light'] as const) {
  test(`PR09 (tema ${tema}): Catálogo mostra categorias, abre os produtos da categoria e o detalhe; Voltar recua um nível`, async ({ page }) => {
    const api = await entrarComoDono(page);
    const sufixo = sufixoUnico();
    const m = await montar(api, sufixo);
    await page.addInitScript((t) => {
      localStorage.setItem('mantine-color-scheme-value', t);
      localStorage.removeItem('ailow-produtos-visao');
    }, tema);
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Produtos' }).first().click();
    await page.getByLabel('Buscar produto').fill(sufixo);
    await expect(page.getByLabel('Carregando')).toHaveCount(0);
    await page.locator('[data-visao-produtos]').getByText('Catálogo', { exact: true }).click();

    // Nível 1: só as categorias (nenhum produto como tile).
    const nivelCategorias = page.locator('[data-catalogo-categorias]');
    await expect(nivelCategorias).toBeVisible();
    await expect(nivelCategorias.locator('.ailow-cartao')).toHaveCount(2);
    await expect(nivelCategorias.locator('.ailow-cartao', { hasText: m.nomeA })).toBeVisible();
    await expect(nivelCategorias.locator('.ailow-cartao', { hasText: m.nomeB })).toBeVisible();
    await expect(page.getByText(m.a1)).toHaveCount(0);
    if (pasta) {
      await page.locator('[data-visao-produtos]').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${pasta}/categorias-${tema}.png` });
    }

    // Nível 2: produtos da categoria A.
    await nivelCategorias.locator('.ailow-cartao', { hasText: m.nomeA }).click();
    const nivelProdutos = page.locator('[data-catalogo-produtos]');
    await expect(nivelProdutos).toBeVisible();
    await expect(nivelProdutos.locator('.ailow-cartao')).toHaveCount(2);
    await expect(nivelProdutos.getByText(m.a1)).toBeVisible();
    await expect(nivelProdutos.getByText(m.a2)).toBeVisible();
    await expect(page.getByText(m.b1)).toHaveCount(0);
    await expect(nivelCategorias).toHaveCount(0);

    // 360 px: sem sobra horizontal e nada do conteúdo fora da janela.
    const medida = await page.evaluate(() => {
      const doc = document.documentElement;
      const fora = [...document.querySelectorAll('main button, main .ailow-cartao')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > window.innerWidth + 0.5 || r.left < -0.5);
      }).length;
      return { documento: doc.scrollWidth - doc.clientWidth, fora };
    });
    expect(medida).toEqual({ documento: 0, fora: 0 });
    if (pasta) {
      await page.locator('[data-visao-produtos]').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${pasta}/produtos-da-categoria-${tema}.png` });
    }

    // Voltar do sistema recua um nível (produtos -> categorias).
    await page.goBack();
    await expect(nivelCategorias).toBeVisible();
    await expect(nivelProdutos).toHaveCount(0);

    // Seta da tela também recua um nível.
    await nivelCategorias.locator('.ailow-cartao', { hasText: m.nomeA }).click();
    await expect(nivelProdutos).toBeVisible();
    await page.getByRole('button', { name: 'Categorias' }).first().click();
    await expect(nivelCategorias).toBeVisible();

    // Tocar no produto abre o detalhe (o mesmo da lista); Voltar fecha o detalhe e fica nos produtos.
    await nivelCategorias.locator('.ailow-cartao', { hasText: m.nomeA }).click();
    await nivelProdutos.locator('.ailow-cartao', { hasText: m.a1 }).click();
    const detalhe = page.getByRole('dialog', { name: 'Produto', exact: true });
    await expect(detalhe.getByText(m.a1, { exact: true })).toBeVisible();
    await page.waitForTimeout(400);
    await page.goBack();
    await expect(detalhe).toBeHidden();
    await expect(nivelProdutos).toBeVisible();

    // Lista continua igual.
    await page.locator('[data-visao-produtos]').getByText('Lista', { exact: true }).click();
    await expect(page.locator('[data-catalogo-produtos], [data-catalogo-categorias]')).toHaveCount(0);
    await expect(page.locator('.ailow-cartao', { hasText: m.b1 })).toBeVisible();
  });
}
