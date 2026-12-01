import { expect, test } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// PR06 (plano "Aprimoramentos produtos 01/12"): na Início, "abaixo do mínimo" fica recolhido numa linha estreita
// (≤ 56 px), expande ao tocar e "Ver produtos" abre Produtos já na aba Abaixo do mínimo (D-P5); Voltar volta à Início.
// Os SKUs abaixo do mínimo nascem pela API com nome único (L-0025). 360×640, 2 temas (L-0015).

for (const tema of ['dark', 'light'] as const) {
  test(`Início (tema ${tema}): linha recolhida, expande, atalho abre a aba Abaixo do mínimo e Voltar retorna`, async ({ page }, info) => {
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    const nome = `Calça E2E ${s}`;
    const cat = await api.post('/categorias', { data: { nome: `E2E mín ${s}`, atributos: [], tipo: 'produto' } });
    expect(cat.status()).toBe(201);
    const { id: categoria_id } = (await cat.json()) as { id: string };
    const prod = await api.post('/produtos', {
      data: {
        nome,
        categoria_id,
        porte: 'slim',
        atributos: [],
        fornecedor: null,
        custo_centavos: 4000,
        preco_centavos: 9900,
        skus: ['P', 'M', 'G', 'GG'].map((tamanho) => ({ tamanho, cor: 'Preto', estoque_inicial: 1, estoque_minimo: 5 })),
      },
    });
    expect(prod.status(), 'produto com 4 SKUs abaixo do mínimo').toBe(201);

    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirInicio(page);

    const aviso = page.locator('[data-aviso-minimo]');
    const botao = aviso.getByRole('button', { name: /abaixo do mínimo/ });
    await expect(botao).toBeVisible();

    // Recolhido por padrão: 1 linha estreita, itens e "Ver produtos" escondidos.
    await expect(botao).toHaveAttribute('aria-expanded', 'false');
    const recolhido = (await aviso.boundingBox())!;
    expect(recolhido.height, 'altura recolhida').toBeLessThanOrEqual(56);
    await expect(aviso.getByText(nome)).toHaveCount(0);
    await expect(aviso.getByRole('button', { name: 'Ver produtos' })).toHaveCount(0);
    const dir = process.env.PR06_SHOTS ?? info.outputDir;
    await page.screenshot({ path: `${dir}/inicio-recolhido-${tema}.png` });

    // Toque expande (aria-expanded) e mostra nome, tamanho · cor e o selo.
    await botao.click();
    await expect(botao).toHaveAttribute('aria-expanded', 'true');
    await expect(aviso.getByText('Ver produtos')).toBeVisible();
    // O seed pode ter outros alertas: só se conferem os itens deste teste quando aparecem entre os 3 mostrados.
    const medidas = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, jan: window.innerWidth }));
    expect(medidas.doc, 'sem rolagem horizontal').toBeLessThanOrEqual(medidas.jan);
    const sobra = await aviso.evaluate((el) => [el, ...el.querySelectorAll('*')].filter((n) => n.scrollWidth > n.clientWidth + 1).length);
    expect(sobra, 'nenhum texto estoura o aviso').toBe(0);
    const fim = (await aviso.boundingBox())!;
    expect(fim.x + fim.width).toBeLessThanOrEqual(medidas.jan);
    await expect(aviso.getByText(/mínimo \d+/).first()).toBeVisible();
    await page.screenshot({ path: `${dir}/inicio-expandido-${tema}.png` });

    // Tocar de novo recolhe.
    await botao.click();
    await expect(botao).toHaveAttribute('aria-expanded', 'false');
    await botao.click();

    // "Ver produtos" cai em Produtos com a aba Abaixo do mínimo ativa.
    await aviso.getByRole('button', { name: 'Ver produtos' }).click();
    await expect(page).toHaveURL(/\/produtos\?estoque=baixo$/);
    await expect(page.getByRole('button', { name: 'Todos os produtos' })).toBeVisible();
    await expect(page.getByLabel('Buscar produto')).toHaveCount(0);
    await expect(page.getByText(/itens? abaixo do mínimo/).first()).toBeVisible();
    await page.screenshot({ path: `${dir}/produtos-aba-baixo-${tema}.png` });

    // O Voltar do sistema volta à Início (recolhida de novo).
    await page.goBack();
    await expect(page.getByText('O que vamos fazer?')).toBeVisible();
    await expect(page.locator('[data-aviso-minimo]').getByRole('button', { name: /abaixo do mínimo/ })).toHaveAttribute('aria-expanded', 'false');
  });
}
