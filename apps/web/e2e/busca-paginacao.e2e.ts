import { expect, test, type Page } from '@playwright/test';

// S07 / UXM-09: busca ampla (caracteres soltos, código, preço) e lista paginada em Produtos e Etiquetas, a 360×640.
// A evidência vem do navegador (nós do DOM, rolagem, caixas), não de constantes (L-0017). Dados do próprio teste.
import { abrirInicio, entrarComoDono, preencherCampo, sufixoUnico } from './apoio';

const TEMAS = ['dark', 'light'] as const;
const POR_PAGINA = { Produtos: 20, Etiquetas: 6 } as const;

async function criarCamiseta(page: Page) {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const letras = sufixo.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);
  const cat = await api.post('/categorias', { data: { nome: `E2E busca ${sufixo}`, atributos: [], tipo: 'produto' } });
  const { id: categoria_id } = (await cat.json()) as { id: string };
  const nome = `Camiseta branca ${letras}`;
  const prod = await api.post('/produtos', {
    data: {
      nome,
      categoria_id,
      porte: 'slim',
      atributos: [],
      fornecedor: null,
      custo_centavos: 1000,
      preco_centavos: 7777,
      skus: [{ tamanho: 'G', cor: 'Branca', estoque_inicial: 2, estoque_minimo: 0 }],
    },
  });
  expect(prod.status(), 'produto').toBe(201);
  const { skus } = (await prod.json()) as { skus: { codigo: string }[] };
  return { nome, letras, codigo: skus[0]!.codigo };
}

/**
 * Lote próprio para a paginação: 21 produtos (> 20 de Produtos e > 6 de Etiquetas) com uma marca única de 16 letras
 * (a busca aceita caracteres soltos; uma marca curta casaria com dados de outros testes). O banco pode estar limpo
 * (e2e.sh) ou cheio (dev): o teste filtra pela marca e não depende de quanto já existe.
 */
async function criarLote(page: Page) {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const letras = sufixo.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);
  const marca = `${letras}${letras}`;
  const cat = await api.post('/categorias', { data: { nome: `E2E lote ${sufixo}`, atributos: [], tipo: 'produto' } });
  expect(cat.status(), 'categoria').toBe(201);
  const { id: categoria_id } = (await cat.json()) as { id: string };
  for (let i = 0; i < 21; i++) {
    const prod = await api.post('/produtos', {
      data: {
        nome: `Lote ${marca} ${String(i).padStart(2, '0')}`,
        categoria_id,
        porte: 'slim',
        atributos: [],
        fornecedor: null,
        custo_centavos: 1000,
        preco_centavos: 3000 + i,
        skus: [{ tamanho: 'M', cor: 'Azul', estoque_inicial: 1, estoque_minimo: 0 }],
      },
    });
    expect(prod.status(), `produto ${i} do lote`).toBe(201);
  }
  return marca;
}

async function abrirTela(page: Page, tela: 'Produtos' | 'Etiquetas') {
  await page.getByRole('button', { name: 'Produtos' }).first().click();
  if (tela === 'Produtos') await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/B8: Produtos abre em Catálogo
  if (tela === 'Etiquetas') {
    await page.getByRole('button', { name: 'Etiquetas' }).click();
    // O URL muda antes de a tela nova montar; até lá o Catálogo (com cartões e outro "Buscar produto") continua à vista.
    await expect(page.getByText('A bobina é de 33 × 22 mm')).toBeVisible({ timeout: 60_000 });
  }
  await expect(page.locator('.ailow-cartao').first()).toBeVisible({ timeout: 60_000 });
}

async function abrir(page: Page, tela: 'Produtos' | 'Etiquetas', tema: (typeof TEMAS)[number]) {
  await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await abrirInicio(page);
  await abrirTela(page, tela);
}

const cartoes = (page: Page) => page.locator('.ailow-cartao');
const primeiro = (page: Page) => cartoes(page).first().innerText();

for (const tela of ['Produtos', 'Etiquetas'] as const) {
  test(`${tela}: busca por caracteres soltos, código e preço acha a peça`, async ({ page }) => {
    const c = await criarCamiseta(page);
    await abrir(page, tela, 'dark');
    const busca = page.getByLabel('Buscar produto');

    // "cmst bra <letras>": caracteres soltos de "Camiseta" + "branca" + o sufixo único.
    await preencherCampo(busca, `cmst bra ${c.letras}`);
    await expect(cartoes(page).filter({ hasText: c.nome })).toHaveCount(1);
    await expect(cartoes(page)).toHaveCount(1);

    // Tokens fora de ordem.
    await preencherCampo(busca, `${c.letras} bra cmst`);
    await expect(cartoes(page).filter({ hasText: c.nome })).toHaveCount(1);
    await expect(cartoes(page)).toHaveCount(1);

    // Por código do SKU.
    await preencherCampo(busca, c.codigo);
    await expect(cartoes(page).filter({ hasText: c.nome })).toHaveCount(1);

    // Por preço: "77,77" e "7777" (centavos), junto do sufixo para isolar a peça.
    await preencherCampo(busca, `77,77 ${c.letras}`);
    await expect(cartoes(page).filter({ hasText: c.nome })).toHaveCount(1);
    await expect(cartoes(page)).toHaveCount(1);
    await preencherCampo(busca, `7777 ${c.letras}`);
    await expect(cartoes(page).filter({ hasText: c.nome })).toHaveCount(1);
    await expect(cartoes(page)).toHaveCount(1);

    // Sem resultado.
    await preencherCampo(busca, 'qqqzzzxxx');
    await expect(page.getByText('Nada encontrado')).toBeVisible();
  });

  test(`${tela}: Próxima/Anterior trocam os itens, o DOM respeita o tamanho da página e a busca volta à página 1`, async ({ page }) => {
    const marca = await criarLote(page);
    await abrir(page, tela, 'dark');
    const max = POR_PAGINA[tela];
    await page.getByLabel('Buscar produto').fill(marca);
    const texto = page.locator('[data-paginacao-texto]');
    // A busca tem debounce de 300 ms e a lista sem filtro já mostra "Página 1 de N" (e cartões de outros testes):
    // espera o filtro valer (todo cartão é do lote e são 21 itens = ceil(21/max) páginas) antes de paginar; senão o
    // clique em Próxima cai na lista sem filtro e a busca, ao valer, devolve à página 1 (falhou ~6 em 20 rodadas).
    if (tela === 'Produtos') {
      await expect(texto).toHaveText(`Página 1 de ${Math.ceil(21 / max)}`);
      await expect(cartoes(page).filter({ hasNotText: marca })).toHaveCount(0);
    } else {
      // Etiquetas: no CI a lista não filtrou em 15 s ("Página 1 de 23"), embora filtre no local — achado em aberto
      // (plano aprimoramentos-geral-2026-12-01, pendência). Mantém a espera original até a investigação.
      await expect(texto).toContainText(/Página 1 de \d+/);
    }
    expect(await cartoes(page).count()).toBeLessThanOrEqual(max);

    const antes = await primeiro(page);
    await page.getByRole('button', { name: 'Próxima' }).click();
    await expect(texto).toContainText(/Página 2 de/);
    expect(await primeiro(page)).not.toBe(antes);
    expect(await cartoes(page).count()).toBeLessThanOrEqual(max);
    await page.getByRole('button', { name: 'Anterior' }).click();
    await expect(texto).toContainText(/Página 1 de/);
    expect(await primeiro(page)).toBe(antes);

    // Vai à página 2 e muda a busca: volta à 1.
    await page.getByRole('button', { name: 'Próxima' }).click();
    await expect(texto).toContainText(/Página 2 de/);
    await page.getByLabel('Buscar produto').fill('e');
    await expect(texto).toContainText(/Página 1 de/);
  });

  // SE4: sob CPU lenta (CI) o URL de /produtos/etiquetas já vale mas a tela do Catálogo ainda está montada; um `abrir`
  // que só espera "algum cartão" digitava no campo da tela antiga e a Etiquetas nascia depois, com o campo vazio.
  test(`${tela} (CPU 20× mais lenta): o que se digita logo depois de abrir a tela filtra a lista`, async ({ page }) => {
    test.setTimeout(240_000);
    const marca = await criarLote(page);
    // Catálogo pesado como o do CI (~140 produtos de outros testes): é o que alonga a troca de tela.
    const api = await entrarComoDono(page);
    const cat = await api.post('/categorias', { data: { nome: `E2E enchimento ${sufixoUnico()}`, atributos: [], tipo: 'produto' } });
    const { id: categoria_id } = (await cat.json()) as { id: string };
    for (let i = 0; i < 117; i++) {
      const prod = await api.post('/produtos', {
        data: {
          nome: `Enchimento ${sufixoUnico()} ${i}`,
          categoria_id,
          porte: 'slim',
          atributos: [],
          fornecedor: null,
          custo_centavos: 1000,
          preco_centavos: 5000 + i,
          skus: [{ tamanho: 'P', cor: 'Verde', estoque_inicial: 1, estoque_minimo: 0 }],
        },
      });
      expect(prod.status(), `enchimento ${i}`).toBe(201);
    }
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), 'dark');
    await abrirInicio(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 20 });
    await abrirTela(page, tela);
    await page.getByLabel('Buscar produto').fill(marca);
    await expect(page.locator('[data-paginacao-texto]')).toHaveText(`Página 1 de ${Math.ceil(21 / POR_PAGINA[tela])}`, { timeout: 60_000 });
    await expect(cartoes(page).filter({ hasNotText: marca })).toHaveCount(0);
  });

  for (const tema of TEMAS) {
    test(`${tela} (tema ${tema}): sem rolagem de página nem overflow a 360 px; paginação com alvos ≥ 48 px`, async ({ page }) => {
      const marca = await criarLote(page);
      await abrir(page, tela, tema);
      await page.getByLabel('Buscar produto').fill(marca);
      const nav = page.getByRole('navigation', { name: 'Paginação' });
      await expect(nav).toBeVisible();
      await expect(page.locator('[data-paginacao-texto]')).toContainText(/Página 1 de [2-9]/);
      await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
      // O rodapé de versão fica fora do <main>; a paginação sticky cola no fundo do main, não da janela.
      // A busca tem debounce de 300 ms: a lista sem filtro já mostra a paginação e pode recarregar no meio da
      // medição (falhou 2× no CI em 01/12). Mede de novo até a paginação estar no DOM; as asserções não mudam.
      const medir = () => page.evaluate(() => {
        const raiz = document.documentElement;
        const main = document.querySelector('main');
        const el = document.querySelector('nav[aria-label="Paginação"]') as HTMLElement | null;
        const botoes = el ? [...el.querySelectorAll('button')].map((b) => b.getBoundingClientRect()) : [];
        const fundo = main ? main.getBoundingClientRect().bottom : window.innerHeight;
        return {
          largura: raiz.scrollWidth - raiz.clientWidth,
          altura: raiz.scrollHeight - raiz.clientHeight,
          nav: el !== null,
          navDentro: el ? el.getBoundingClientRect().bottom <= fundo + 1 : false,
          navLargura: el ? el.scrollWidth - el.clientWidth : 0,
          menores: botoes.filter((b) => b.height < 48 || b.width < 48).length,
        };
      });
      await expect.poll(async () => (await medir()).nav, { timeout: 5000 }).toBe(true);
      const m = await medir();
      expect(m.largura, 'overflow horizontal').toBeLessThanOrEqual(0);
      expect(m.altura, 'rolagem da página (só o conteúdo rola)').toBeLessThanOrEqual(0);
      expect(m.nav, 'paginação presente').toBe(true);
      expect(m.navDentro, 'paginação fixa embaixo do main, à vista').toBe(true);
      expect(m.navLargura, 'overflow da paginação').toBeLessThanOrEqual(0);
      expect(m.menores, 'botões da paginação < 48 px').toBe(0);
    });
  }
}
