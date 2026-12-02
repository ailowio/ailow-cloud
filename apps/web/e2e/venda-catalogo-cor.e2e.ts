import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// S13 · H1 (plano Aprimoramentos gerais 01/12): adicionar peça pelo Catálogo da Nova venda depois de escolher a cor.
// Trava o fluxo Categoria > Produto > Tamanho > Cor (> Modelagem) > carrinho: item certo, quantidade e para onde o
// assistente volta. Dados com nome único (L-0025): cada teste cria a própria categoria e o próprio produto.
const CAPTURAS = process.env.E2E_CAPTURAS;
const letras = (s: string) => s.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);

async function criarCategoria(api: APIRequestContext, nome: string): Promise<string> {
  const r = await api.post('/categorias', { data: { nome, atributos: [], tipo: 'produto' } });
  expect(r.status(), await r.text()).toBe(201);
  return ((await r.json()) as { id: string }).id;
}

async function abrirCatalogo(page: Page) {
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).click();
  await expect(page.getByRole('radio', { name: 'Catálogo' })).toBeChecked();
  const assistente = page.locator('[data-wizard-catalogo]');
  await expect(assistente).toHaveAttribute('data-wizard-catalogo', 'categoria');
  return assistente;
}

test('H1: produto novo de 2 eixos (tamanho, cor): cor adiciona, volta à categoria, outra cor e a mesma cor 2x somam certo', async ({ page }) => {
  test.setTimeout(90_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const nomeCat = `E2E H1 a ${s}`;
  const nomeProduto = `Modeladora H1 ${s}`;
  const catId = await criarCategoria(api, nomeCat);
  const skus = ['P', 'M', 'G', 'GG'].flatMap((tamanho) =>
    ['Preto', 'Nude'].map((cor) => ({ tamanho, cor, estoque_inicial: 5, estoque_minimo: 0 })),
  );
  const prod = await api.post('/produtos', {
    data: { nome: nomeProduto, categoria_id: catId, atributos: [], fornecedor: null, custo_centavos: 4000, preco_centavos: 9900, skus },
  });
  expect(prod.status(), await prod.text()).toBe(201);

  const assistente = await abrirCatalogo(page);
  const adicionar = async (tamanho: string, cor: string) => {
    await assistente.getByRole('button', { name: nomeCat }).click();
    await assistente.getByRole('button', { name: nomeProduto }).click();
    await expect(assistente).toHaveAttribute('data-wizard-catalogo', 'eixo:tamanho');
    await assistente.getByRole('button', { name: tamanho, exact: true }).click();
    await expect(assistente).toHaveAttribute('data-wizard-catalogo', 'eixo:cor');
    await assistente.getByRole('button', { name: new RegExp(`^${cor}`) }).click();
  };

  await adicionar('P', 'Preto');
  await expect(page.getByTestId('barra-carrinho')).toContainText('1');
  // Hoje: depois de adicionar, o Catálogo embutido recomeça na categoria, sem diálogo, e segue em Catálogo.
  await expect(assistente).toHaveAttribute('data-wizard-catalogo', 'categoria');
  await expect(page.getByRole('radio', { name: 'Catálogo' })).toBeChecked();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/H1-depois-de-adicionar.png` });

  await adicionar('P', 'Nude'); // outra cor do mesmo produto: linha nova
  await expect(page.getByTestId('barra-carrinho')).toContainText('2');
  await adicionar('P', 'Preto'); // mesma variação 2x: soma na mesma linha
  await expect(page.getByTestId('barra-carrinho')).toContainText('3');

  await page.getByRole('button', { name: /^Carrinho com 3 itens/ }).click();
  await expect(page).toHaveURL(/\/vendas\/carrinho$/);
  const linhas = page.locator('[data-caracteristicas]');
  await expect(linhas).toHaveCount(2);
  await expect(linhas.nth(0)).toContainText('Tamanho: P');
  await expect(linhas.nth(0)).toContainText('Cor: Preto');
  await expect(linhas.nth(1)).toContainText('Cor: Nude');
  await expect(page.getByText('2 × R$')).toHaveCount(1);
  await expect(page.getByText('1 × R$')).toHaveCount(1);
});

// S13/H1: era vermelho porque GET /produtos não devolvia `sku.eixos`; a S13b passou a devolvê-los (reativado).
test('H1: produto novo com 3 eixos (tamanho, cor, modelagem): o último eixo adiciona a variação certa', async ({ page }) => {
  test.setTimeout(120_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const nomeCat = `E2E H1 b ${s}`;
  const nomeEixo = `Modelagem ${letras(s)}`;
  const nomeProduto = `Modeladora H1b ${s}`;
  const catId = await criarCategoria(api, nomeCat);

  const e = await api.post('/eixos-grade', { data: { nome: nomeEixo, tipo_valor: 'texto' } });
  expect(e.status(), await e.text()).toBe(201);
  const eixo = (await e.json()) as { id: string; slug: string };
  for (const [valor, codigo] of [['Slim', 'SLI'], ['Plus', 'PLU']] as const) {
    const v = await api.post(`/eixos-grade/${eixo.id}/valores`, { data: { nome: valor, codigo } });
    expect(v.status(), await v.text()).toBe(201);
  }
  const lib = (await (await api.get('/eixos-grade')).json()) as { eixos: { id: string; slug: string }[] };
  const tam = lib.eixos.find((x) => x.slug === 'tamanho')!;
  const cor = lib.eixos.find((x) => x.slug === 'cor')!;
  const put = await api.put(`/categorias/${catId}/eixos`, {
    data: { eixos: [{ eixo_id: tam.id, seq: 0 }, { eixo_id: cor.id, seq: 1 }, { eixo_id: eixo.id, seq: 2 }] },
  });
  expect(put.status()).toBe(204);

  const skus = ['P', 'M'].flatMap((tamanho) =>
    ['Preto', 'Nude'].flatMap((c) =>
      ['SLI', 'PLU'].map((codigo) => ({
        tamanho,
        cor: c,
        estoque_inicial: 5,
        estoque_minimo: 0,
        extras: [{ slug: eixo.slug, valor: codigo }],
      })),
    ),
  );
  const prod = await api.post('/produtos', {
    data: { nome: nomeProduto, categoria_id: catId, atributos: [], fornecedor: null, custo_centavos: 4000, preco_centavos: 12900, skus },
  });
  expect(prod.status(), await prod.text()).toBe(201);
  expect(((await prod.json()) as { skus: unknown[] }).skus).toHaveLength(8);

  // Causa-raiz: a lista de produtos tem de dizer em quais eixos cada variação se distingue; sem `eixos` no SKU o
  // assistente só conhece tamanho e cor e adiciona a 1ª variação que casa (sempre a mesma modelagem).
  const lista = await api.get(`/produtos?q=${encodeURIComponent(nomeProduto)}`);
  const { produtos } = (await lista.json()) as { produtos: { nome: string; skus: { eixos?: { slug: string }[] }[] }[] };
  const doTeste = produtos.find((p) => p.nome === nomeProduto)!;
  expect(doTeste.skus[0]!.eixos?.map((x) => x.slug)).toEqual(['tamanho', 'cor', eixo.slug]);

  const assistente = await abrirCatalogo(page);
  const barra = page.getByTestId('barra-carrinho');
  const adicionar = async (tamanho: string, c: string, modelagem: string) => {
    const antes = (await barra.count()) > 0 ? ((await barra.textContent()) ?? '') : null;
    await assistente.getByRole('button', { name: nomeCat }).click();
    await assistente.getByRole('button', { name: nomeProduto }).click();
    await assistente.getByRole('button', { name: tamanho, exact: true }).click();
    await assistente.getByRole('button', { name: new RegExp(`^${c}`) }).click();
    // Escolher a cor NÃO adiciona: ainda falta a modelagem (3º eixo); o carrinho fica como estava.
    await expect(assistente).toHaveAttribute('data-wizard-catalogo', `eixo:${eixo.slug}`);
    if (antes === null) await expect(barra).toHaveCount(0);
    else await expect(barra).toHaveText(antes);
    await assistente.getByRole('button', { name: new RegExp(`^${modelagem}`) }).click();
  };

  await adicionar('P', 'Preto', 'Slim');
  await expect(page.getByTestId('barra-carrinho')).toContainText('1');
  await expect(assistente).toHaveAttribute('data-wizard-catalogo', 'categoria');
  await adicionar('P', 'Nude', 'Plus');
  await expect(page.getByTestId('barra-carrinho')).toContainText('2');
  await adicionar('P', 'Preto', 'Slim');
  await expect(page.getByTestId('barra-carrinho')).toContainText('3');

  await page.getByRole('button', { name: /^Carrinho com 3 itens/ }).click();
  const linhas = page.locator('[data-caracteristicas]');
  await expect(linhas).toHaveCount(2);
  await expect(linhas.nth(0)).toContainText('Cor: Preto');
  await expect(linhas.nth(0)).toContainText(`${nomeEixo}: Slim`);
  await expect(linhas.nth(1)).toContainText('Cor: Nude');
  await expect(linhas.nth(1)).toContainText(`${nomeEixo}: Plus`);
  await expect(page.getByText('2 × R$')).toHaveCount(1);
});
