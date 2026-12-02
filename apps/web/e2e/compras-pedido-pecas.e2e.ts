import { mkdirSync } from 'node:fs';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// S29 · D2, D3, A7 (plano aprimoramentos-geral-2026-12-01): o passo "Quais peças?" do Novo pedido usa o mesmo
// Catálogo/Lista e o mesmo carrinho da Nova venda. Catálogo é o padrão (categoria > produto > variação), a Lista fica a
// 1 toque, TODAS as peças são alcançáveis (inclusive as sem estoque: compra serve justamente para repor), o card é o da
// venda com o CUSTO no lugar do preço, a barra do carrinho mostra itens e total (custo × qtd) e a prova do pedido
// salvo vem da API (L-0017). Dados com nome único (L-0025). 360×640, 2 temas.
test.use({ hasTouch: true });

const TEMAS = ['light', 'dark'] as const;
const PASTA = process.env.E2E_CAPTURAS;
const letras = (s: string) => s.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);
const principal = (page: Page) => page.locator('[data-botao="principal"]');

interface SkuCriado {
  id: string;
  codigo: string;
}

async function criarProduto(
  api: APIRequestContext,
  categoriaId: string,
  nome: string,
  custo: number,
  skus: { tamanho: string; cor: string; estoque_inicial: number }[],
): Promise<SkuCriado[]> {
  const r = await api.post('/produtos', {
    data: {
      nome,
      categoria_id: categoriaId,
      atributos: [],
      fornecedor: null,
      custo_centavos: custo,
      preco_centavos: custo * 2,
      skus: skus.map((s) => ({ ...s, estoque_minimo: 0 })),
    },
  });
  expect(r.status(), await r.text()).toBe(201);
  return ((await r.json()) as { skus: SkuCriado[] }).skus;
}

async function capturar(page: Page, nome: string) {
  if (!PASTA) return;
  mkdirSync(PASTA, { recursive: true });
  await page.screenshot({ path: `${PASTA}/${nome}.png` });
}

/** L-0015: sem rolagem lateral e a barra do carrinho dentro da janela. */
async function semEstouro(page: Page, rotulo: string) {
  const m = await page.evaluate(() => {
    const r = document.documentElement;
    const main = document.getElementById('conteudo');
    return { dw: r.scrollWidth - r.clientWidth, mw: main ? main.scrollWidth - main.clientWidth : 0 };
  });
  expect(m.dw, `${rotulo}: rolagem lateral da página`).toBeLessThanOrEqual(0);
  expect(m.mw, `${rotulo}: rolagem lateral do conteúdo`).toBeLessThanOrEqual(0);
}

/** A barra do carrinho não cobre o rodapé (Voltar/Continuar): termina onde o rodapé começa, dentro da janela. */
async function barraAcimaDoRodape(page: Page, rotulo: string) {
  const b = await page.getByTestId('barra-carrinho').boundingBox();
  const p = await principal(page).boundingBox();
  const altura = page.viewportSize()?.height ?? 640;
  expect(b && p, `${rotulo}: barra e botão principal visíveis`).toBeTruthy();
  expect((b?.y ?? 0) + (b?.height ?? 0), `${rotulo}: barra acima do rodapé`).toBeLessThanOrEqual((p?.y ?? 0) + 1);
  expect((p?.y ?? 0) + (p?.height ?? 0), `${rotulo}: rodapé dentro da janela`).toBeLessThanOrEqual(altura);
}

for (const tema of TEMAS) {
  test(`S29 (${tema}): Catálogo padrão, todas as peças na Lista, carrinho com totais e pedido salvo certo`, async ({ page }) => {
    test.setTimeout(150_000);
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    const L = letras(s);
    const nomeForn = `Forn S29 ${s}`;
    const nomeCat = `E2E S29 ${s}`;
    const nomeA = `Peça S29 ${s} A`;
    const nomeB = `Peça S29 ${s} B`;

    const f = await api.post('/fornecedores', { data: { nome: nomeForn, whatsapp: `1198${s.slice(0, 7)}`, cnpj: null } });
    expect(f.status(), 'fornecedor de apoio').toBe(201);
    const cat = await api.post('/categorias', { data: { nome: nomeCat, atributos: [], tipo: 'produto' } });
    expect(cat.status()).toBe(201);
    const catId = ((await cat.json()) as { id: string }).id;
    // Produto A: 6 variações (P/M/G × 2 cores), custo 40,00; uma sem estoque. Produto B: 2 variações, SEM estoque, custo 25,50.
    const skusA = await criarProduto(
      api,
      catId,
      nomeA,
      4000,
      ['P', 'M', 'G'].flatMap((tamanho) =>
        [`Rosa${L}`, `Azul${L}`].map((cor) => ({ tamanho, cor, estoque_inicial: tamanho === 'G' && cor.startsWith('Azul') ? 0 : 5 })),
      ),
    );
    const skusB = await criarProduto(api, catId, nomeB, 2550, [
      { tamanho: 'P', cor: `Rosa${L}`, estoque_inicial: 0 },
      { tamanho: 'P', cor: `Azul${L}`, estoque_inicial: 0 },
    ]);
    const todos = [...skusA, ...skusB];
    expect(todos.length, '8 peças de apoio').toBe(8);
    const aPRosa = skusA[0] as SkuCriado; // P · Rosa (custo 40,00)
    const bPAzul = skusB[1] as SkuCriado; // P · Azul (custo 25,50, sem estoque)

    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirInicio(page);
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
    await page.getByRole('button', { name: 'Compras' }).first().click();
    await page.getByRole('button', { name: /Pedidos/ }).first().click();
    await page.getByRole('button', { name: 'Novo pedido' }).click();
    await page.getByLabel('Buscar fornecedor').fill(nomeForn);
    await page.getByRole('button', { name: nomeForn }).click();
    await principal(page).click();
    await expect(page.getByRole('heading', { name: 'Quais peças?', level: 2 })).toBeVisible();

    // 1) Abre no Catálogo (padrão da venda); sem campo de busca e sem barra de carrinho (carrinho vazio).
    await expect(page.getByRole('radio', { name: 'Catálogo' })).toBeChecked();
    const catalogo = page.locator('[data-wizard-catalogo]');
    await expect(catalogo).toHaveAttribute('data-wizard-catalogo', 'categoria');
    await expect(page.getByLabel('Buscar peça')).toHaveCount(0);
    await expect(page.getByTestId('barra-carrinho')).toHaveCount(0);
    await semEstouro(page, 'catálogo vazio');
    await capturar(page, `S29-catalogo-${tema}`);

    // 2) Categoria > produto > tamanho > cor adiciona ao carrinho e recomeça na categoria.
    const adicionar = async (produto: string, tamanho: string, cor: string) => {
      await catalogo.getByRole('button', { name: nomeCat }).click();
      await catalogo.getByRole('button', { name: produto }).click();
      await expect(catalogo).toHaveAttribute('data-wizard-catalogo', 'eixo:tamanho');
      await catalogo.getByRole('button', { name: tamanho, exact: true }).click();
      await expect(catalogo).toHaveAttribute('data-wizard-catalogo', 'eixo:cor');
      await catalogo.getByRole('button', { name: new RegExp(`^${cor}`) }).click();
      await expect(catalogo).toHaveAttribute('data-wizard-catalogo', 'categoria');
    };
    const barra = page.getByTestId('barra-carrinho');
    await adicionar(nomeA, 'P', `Rosa${L}`);
    await expect(barra).toContainText('R$ 40,00');
    await adicionar(nomeA, 'P', `Rosa${L}`); // mesma variação: soma na mesma linha
    await expect(barra).toContainText('R$ 80,00');
    await adicionar(nomeB, 'P', `Azul${L}`); // sem estoque: compra pode (é para repor)
    await expect(barra).toContainText('R$ 105,50');
    await expect(barra.getByRole('button')).toHaveAccessibleName(/3 itens/);
    await semEstouro(page, 'catálogo com carrinho');
    await barraAcimaDoRodape(page, 'catálogo com carrinho');
    await capturar(page, `S29-catalogo-carrinho-${tema}`);

    // 3) Tocar na barra mostra o resumo (2 linhas: 2× A·P·Rosa e 1× B·P·Azul).
    await barra.getByRole('button').click();
    const resumo = page.locator('[data-resumo-pedido]');
    await expect(resumo).toBeVisible();
    await expect(resumo.locator('[data-linha-pedido]')).toHaveCount(2);
    await expect(resumo).toContainText(nomeA);
    await expect(resumo).toContainText(nomeB);
    await semEstouro(page, 'resumo');
    await capturar(page, `S29-resumo-${tema}`);
    await page.getByRole('button', { name: 'Voltar às peças' }).click();
    await expect(resumo).toHaveCount(0);

    // 4) Lista a 1 toque: busca acha as 8 peças (> 6), com e sem estoque, percorrendo as páginas.
    await page.locator('label', { hasText: 'Lista' }).click();
    await expect(page.getByRole('radio', { name: 'Lista' })).toBeChecked();
    await page.getByLabel('Buscar peça').fill(`Peça S29 ${s}`);
    const cards = page.locator('[data-toque="peca"]');
    // A busca espera a pessoa parar de digitar: 8 peças em páginas de 5 = "Página 1 de 2" só depois de filtrar.
    await expect(page.locator('[data-paginacao-texto]')).toHaveText('Página 1 de 2');
    const vistos = new Set<string>();
    for (let pagina = 0; pagina < 6; pagina++) {
      for (const t of await cards.allInnerTexts()) {
        const achado = todos.find((x) => t.includes(x.codigo));
        if (achado) vistos.add(achado.codigo);
      }
      const proxima = page.getByRole('button', { name: 'Próxima' });
      if ((await proxima.count()) === 0 || (await proxima.isDisabled())) break;
      await proxima.click();
    }
    expect([...vistos].sort(), 'todas as 8 peças alcançáveis pela Lista').toEqual(todos.map((x) => x.codigo).sort());
    await semEstouro(page, 'lista');

    // 5) Stepper do card da venda: A·P·Rosa está com 2; "Mais" leva a 3 e o total acompanha (3×40,00 + 25,50).
    await page.getByLabel('Buscar peça').fill(aPRosa.codigo);
    const cartaoA = page.locator('[data-toque="peca"]', { hasText: aPRosa.codigo });
    await expect(cartaoA.locator('[data-qtd-carrinho]')).toHaveText('2');
    await cartaoA.getByRole('button', { name: new RegExp(`^Mais ${nomeA}`) }).click();
    await expect(cartaoA.locator('[data-qtd-carrinho]')).toHaveText('3');
    await expect(barra).toContainText('R$ 145,50');
    await expect(barra.getByRole('button')).toHaveAccessibleName(/4 itens/);
    await barraAcimaDoRodape(page, 'lista com carrinho');
    await capturar(page, `S29-lista-${tema}`);

    // 6) Confira e salve: o pedido gravado tem os itens e as quantidades certos (prova pela API).
    await principal(page).click();
    await expect(page.getByRole('heading', { name: 'Confira e salve', level: 2 })).toBeVisible();
    await expect(page.locator('[data-assistente]')).toContainText('R$ 145,50');
    const resposta = page.waitForResponse((r) => r.url().includes('/compras') && r.request().method() === 'POST');
    await principal(page).click();
    expect((await resposta).ok(), 'POST /compras respondeu ok').toBe(true);

    const lista = (await (await api.get('/compras')).json()) as { pedidos: { id: string; fornecedor_nome: string; total_centavos: number }[] };
    const ped = lista.pedidos.find((p) => p.fornecedor_nome === nomeForn);
    expect(ped, 'o pedido existe na API').toBeTruthy();
    expect(ped?.total_centavos).toBe(14550);
    const det = (await (await api.get(`/compras/${ped?.id}`)).json()) as {
      itens: { sku_id: string; quantidade: number; custo_unitario_centavos: number }[];
    };
    expect(det.itens).toHaveLength(2);
    expect(det.itens.find((i) => i.sku_id === aPRosa.id)).toMatchObject({ quantidade: 3, custo_unitario_centavos: 4000 });
    expect(det.itens.find((i) => i.sku_id === bPAzul.id)).toMatchObject({ quantidade: 1, custo_unitario_centavos: 2550 });
  });
}
