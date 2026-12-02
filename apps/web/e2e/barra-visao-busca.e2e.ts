import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// SU1 · pedido do Pedro 02/12 (plano aprimoramentos-geral-2026-12-01): a barra "Catálogo | Lista | Filtros(ícone)" é a
// mesma na Nova venda e em Produtos. Catálogo antes de Lista; Filtros só com o ícone (nome acessível "Filtros", sem
// texto visível, só a largura do ícone); o controle segmentado ocupa o resto da linha; mesma altura. Na Nova venda os
// filtros (categoria e cor) reduzem Catálogo e Lista. Tudo medido no navegador, a 360×640, nos 2 temas (L-0015, L-0017).
// SU1_SHOTS=<pasta> salva screenshots (só para revisão humana).

const pasta = process.env.SU1_SHOTS;
const letras = (s: string) => s.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);

interface Montado {
  nomeCatA: string;
  nomeCatB: string;
  corY: string;
  ax: string;
  ay: string;
  by: string;
}

/** Categorias A e B; cores X e Y; produtos A-X, A-Y e B-Y, todos com estoque (aparecem no Catálogo da venda). */
async function montar(api: APIRequestContext, sufixo: string): Promise<Montado> {
  const categoria = async (nome: string) => {
    const r = await api.post('/categorias', { data: { nome, atributos: [], tipo: 'produto' } });
    expect(r.status(), `categoria ${nome}`).toBe(201);
    return ((await r.json()) as { id: string }).id;
  };
  const nomeCatA = `E2E Barra A ${sufixo}`;
  const nomeCatB = `E2E Barra B ${sufixo}`;
  const catA = await categoria(nomeCatA);
  const catB = await categoria(nomeCatB);
  const corX = `Bx${letras(sufixo)}`;
  const corY = `By${letras(sufixo)}`;
  for (const nome of [corX, corY]) {
    const r = await api.post('/opcoes-grade', { data: { tipo: 'cor', nome } });
    expect(r.status(), `cor ${nome}`).toBe(201);
  }
  const produto = async (nome: string, categoria_id: string, cor: string) => {
    const r = await api.post('/produtos', {
      data: {
        nome,
        categoria_id,
        porte: 'slim',
        atributos: [],
        fornecedor: null,
        custo_centavos: 4000,
        preco_centavos: 9900,
        skus: [{ tamanho: 'M', cor, estoque_inicial: 3, estoque_minimo: 0 }],
      },
    });
    expect(r.status(), `produto ${nome}`).toBe(201);
    return nome;
  };
  return {
    nomeCatA,
    nomeCatB,
    corY,
    ax: await produto(`Barra AX ${sufixo}`, catA, corX),
    ay: await produto(`Barra AY ${sufixo}`, catA, corY),
    by: await produto(`Barra BY ${sufixo}`, catB, corY),
  };
}

async function abrirTela(page: Page, tela: 'Produtos' | 'Vendas', tema: 'dark' | 'light') {
  await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await abrirInicio(page);
  await page.getByRole('button', { name: tela }).first().click();
  const controle = page.getByRole('radiogroup', { name: 'Visão das peças' });
  await expect(controle).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
}

const botaoFiltros = (page: Page) => page.getByRole('button', { name: /^Filtros/ });

async function abrirEAplicar(page: Page, escolha: { categoria?: string; cor?: string }) {
  await botaoFiltros(page).click();
  const dialogo = page.getByRole('dialog', { name: 'Filtros' });
  await expect(dialogo.locator('[data-filtros-produtos]')).toBeVisible();
  if (escolha.categoria) await dialogo.getByRole('radiogroup', { name: 'Categoria' }).getByRole('radio', { name: escolha.categoria, exact: true }).click();
  if (escolha.cor) await dialogo.getByRole('radiogroup', { name: 'Cor' }).getByRole('radio', { name: escolha.cor, exact: true }).click();
  await dialogo.getByRole('button', { name: 'Aplicar' }).click();
  await expect(dialogo).toBeHidden();
}

async function medidasDaBarra(page: Page, controle: Locator) {
  const raiz = controle.locator('xpath=ancestor-or-self::*[contains(@class,"mantine-SegmentedControl-root")][1]');
  const rc = await raiz.boundingBox();
  const rb = await botaoFiltros(page).boundingBox();
  const cat = await controle.locator('label', { hasText: 'Catálogo' }).boundingBox();
  const lis = await controle.locator('label', { hasText: 'Lista' }).boundingBox();
  const cortes = await controle.evaluate((el) =>
    [...el.querySelectorAll('label')].map((l) => {
      const texto = l.querySelector('span:not([class])') ?? [...l.querySelectorAll('span')].pop();
      const t = texto as HTMLElement;
      const rl = l.getBoundingClientRect();
      const rt = t.getBoundingClientRect();
      return {
        nome: t.textContent,
        sobra: t.scrollWidth - t.clientWidth,
        foraEsq: Math.round(rl.left - rt.left),
        foraDir: Math.round(rt.right - rl.right),
      };
    }),
  );
  const visivel = await botaoFiltros(page).evaluate((b) => (b as HTMLElement).innerText.trim());
  const doc = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  return { rc, rb, cat, lis, cortes, visivel, doc };
}

for (const tela of ['Produtos', 'Vendas'] as const) {
  for (const tema of ['dark', 'light'] as const) {
    test(`SU1 (${tela}, ${tema}): Catálogo antes de Lista; Filtros só com ícone; controle preenche o resto da linha`, async ({ page }) => {
      await entrarComoDono(page);
      await abrirTela(page, tela, tema);
      const controle = page.getByRole('radiogroup', { name: 'Visão das peças' });

      const m = await medidasDaBarra(page, controle);
      expect(m.cat && m.lis && m.cat.x < m.lis.x, 'Catálogo à esquerda de Lista').toBe(true);
      expect(m.rc && m.rb && m.rb.x > m.rc.x + m.rc.width - 0.5, 'Filtros à direita do controle').toBe(true);
      expect(m.visivel, 'botão Filtros sem texto visível').toBe('');
      await expect(botaoFiltros(page)).toHaveAccessibleName('Filtros');
      expect(m.rb!.width, 'largura só do ícone').toBeLessThanOrEqual(56);
      expect(m.rb!.width, 'alvo de toque').toBeGreaterThanOrEqual(44);
      expect(m.rb!.height, 'alvo de toque').toBeGreaterThanOrEqual(44);
      expect(Math.abs(m.rb!.height - m.rc!.height), 'mesma altura').toBeLessThanOrEqual(1);
      const folga = m.rb!.x - (m.rc!.x + m.rc!.width);
      expect(folga, 'controle termina onde o botão começa (só o espaço entre eles)').toBeGreaterThanOrEqual(0);
      expect(folga, 'controle termina onde o botão começa (só o espaço entre eles)').toBeLessThanOrEqual(16);
      for (const c of m.cortes) {
        expect(c.sobra, `rótulo ${c.nome} sem corte`).toBeLessThanOrEqual(0);
        expect(Math.max(c.foraEsq, c.foraDir), `rótulo ${c.nome} dentro da opção`).toBeLessThanOrEqual(0);
      }
      expect(m.doc, 'sem rolagem horizontal').toBeLessThanOrEqual(0);

      // Catálogo é a visão padrão nas duas telas.
      await expect(page.getByRole('radio', { name: 'Catálogo' })).toBeChecked();
      if (pasta) {
        await controle.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${pasta}/${tela === 'Vendas' ? 'venda' : 'produtos'}-barra-${tema}.png` });
      }
    });
  }
}

for (const tema of ['dark', 'light'] as const) {
  test(`SU1 (Nova venda, ${tema}): filtrar por categoria e cor reduz Catálogo e Lista; indicador de filtro ativo`, async ({ page }) => {
    const api = await entrarComoDono(page);
    const sufixo = sufixoUnico();
    const m = await montar(api, sufixo);
    await abrirTela(page, 'Vendas', tema);
    await expect(botaoFiltros(page)).toHaveAccessibleName('Filtros');

    // Sem filtro: o Catálogo oferece as duas categorias criadas aqui.
    const catalogo = page.locator('[data-wizard-catalogo]');
    await expect(catalogo.getByText(m.nomeCatA, { exact: true })).toBeVisible();
    await expect(catalogo.getByText(m.nomeCatB, { exact: true })).toBeVisible();

    // Categoria A: o Catálogo só tem a A; indicador aparece (nome acessível com a contagem).
    await abrirEAplicar(page, { categoria: m.nomeCatA });
    await expect(page.getByRole('button', { name: 'Filtros (1)' })).toBeVisible();
    await expect(page.locator('[data-chip-filtro]')).toHaveCount(1);
    await expect(catalogo.getByText(m.nomeCatA, { exact: true })).toBeVisible();
    if (pasta) {
      await page.getByRole('radiogroup', { name: 'Visão das peças' }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${pasta}/venda-filtro-ativo-${tema}.png` });
    }
    await expect(catalogo.getByText(m.nomeCatB, { exact: true })).toHaveCount(0);
    await catalogo.getByText(m.nomeCatA, { exact: true }).click();
    await expect(catalogo.getByText(m.ax, { exact: true })).toBeVisible();
    await expect(catalogo.getByText(m.ay, { exact: true })).toBeVisible();
    await expect(catalogo.getByText(m.by, { exact: true })).toHaveCount(0);

    // Lista com a busca do sufixo: só AX e AY (o filtro vale na Lista).
    await page.locator('label', { hasText: 'Lista' }).click();
    await page.getByLabel('Buscar').fill(sufixo);
    await expect(page.getByText(m.ax, { exact: true })).toBeVisible();
    await expect(page.getByText(m.ay, { exact: true })).toBeVisible();
    await expect(page.getByText(m.by, { exact: true })).toHaveCount(0);

    // + cor Y: só AY, na Lista e no Catálogo.
    await abrirEAplicar(page, { cor: m.corY });
    await expect(page.getByRole('button', { name: 'Filtros (2)' })).toBeVisible();
    await expect(page.getByText(m.ay, { exact: true })).toBeVisible();
    await expect(page.getByText(m.ax, { exact: true })).toHaveCount(0);
    await page.locator('label', { hasText: 'Catálogo' }).click();
    await expect(catalogo.getByText(m.nomeCatA, { exact: true })).toBeVisible();
    await expect(catalogo.getByText(m.nomeCatB, { exact: true })).toHaveCount(0);
    await catalogo.getByText(m.nomeCatA, { exact: true }).click();
    await expect(catalogo.getByText(m.ay, { exact: true })).toBeVisible();
    await expect(catalogo.getByText(m.ax, { exact: true })).toHaveCount(0);

    // Limpar filtros: volta tudo, indicador some.
    await page.getByRole('button', { name: 'Limpar filtros' }).click();
    await expect(page.getByRole('button', { name: 'Filtros', exact: true })).toBeVisible();
    await expect(page.locator('[data-chip-filtro]')).toHaveCount(0);
  });
}
