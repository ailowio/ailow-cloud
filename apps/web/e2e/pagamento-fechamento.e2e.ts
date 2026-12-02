import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

// VF-B3 / D-V8: pagamento com 1 forma pelo total (padrão), "Adicionar outra forma" (divisão) e seções separadas.
// Peça de preço único por teste (L-0008): o extrato do dia é conferido pelos valores do próprio teste.
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

const TEMAS = ['dark', 'light'] as const;

async function criarPecaComPreco(api: APIRequestContext, sufixo: string, preco: number) {
  const cat = await api.post('/categorias', { data: { nome: `E2E ${sufixo}`, atributos: [], tipo: 'produto' } });
  expect(cat.status()).toBe(201);
  const { id: categoria_id } = (await cat.json()) as { id: string };
  const prod = await api.post('/produtos', {
    data: {
      nome: `Peça E2E ${sufixo}`,
      categoria_id,
      porte: 'slim',
      atributos: [],
      fornecedor: null,
      custo_centavos: 1000,
      preco_centavos: preco,
      skus: [{ tamanho: 'M', cor: `Cor${sufixo.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string)}`, estoque_inicial: 5, estoque_minimo: 0 }],
    },
  });
  expect(prod.status()).toBe(201);
  const { skus } = (await prod.json()) as { skus: { id: string; codigo: string }[] };
  return skus[0]!.codigo;
}

async function irAoFechamento(page: Page, tema: (typeof TEMAS)[number], preco: number) {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const celular = `119${sufixo}`;
  const cliente = await api.post('/clientes', { data: { nome: `E2E ${sufixo}`, celular, aviso_lgpd: false } });
  expect(cliente.status()).toBe(201);
  const codigo = await criarPecaComPreco(api, sufixo, preco);
  await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/C1: a Nova venda abre em Catálogo
  await page.getByLabel('Buscar').fill(codigo);
  await page.locator('[data-toque="peca"]', { hasText: codigo }).click();
  await page.getByRole('button', { name: 'Finalizar', exact: true }).click();
  await page.getByLabel('Celular do cliente').fill(celular);
  await expect(page.getByText(`E2E ${sufixo}`)).toBeVisible();
  return api;
}

const secao = (page: Page, nome: string) => page.locator(`[data-secao="${nome}"]`);
const formas = (page: Page) => page.locator('[data-formas]');

test('Caminho padrão: Total a pagar, 4 formas com ícone, sem campo de valor; trocar de forma é tocar em outra', async ({ page }) => {
  await irAoFechamento(page, 'light', 9900);
  for (const nome of ['Cliente', 'Desconto', 'Pagamento']) await expect(secao(page, nome)).toBeVisible();
  await expect(secao(page, 'Pagamento')).toContainText('Total a pagar');
  await expect(secao(page, 'Pagamento')).toContainText('99,00');
  await expect(page.getByRole('textbox', { name: /Valor da forma/ })).toHaveCount(0);
  for (const nome of ['Dinheiro', 'Pix', 'Débito', 'Crédito']) {
    await expect(formas(page).getByRole('button', { name: nome })).toBeVisible();
    await expect(formas(page).getByRole('button', { name: nome }).locator('svg')).toHaveCount(1);
  }
  await expect(page.getByRole('main').getByRole('button', { name: 'Finalizar', exact: true })).toBeDisabled();
  await formas(page).getByRole('button', { name: 'Pix' }).click();
  await expect(formas(page).getByRole('button', { name: 'Pix' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('main').getByRole('button', { name: 'Finalizar', exact: true })).toBeEnabled();
  await formas(page).getByRole('button', { name: 'Dinheiro' }).click();
  await expect(formas(page).getByRole('button', { name: 'Pix' })).toHaveAttribute('aria-pressed', 'false');
  await expect(formas(page).getByRole('button', { name: 'Dinheiro' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-financeiro-hoje]')).toContainText('Dinheiro');
});

test('Desconto: nome acessível completo nos botões (D-V7)', async ({ page }) => {
  await irAoFechamento(page, 'light', 9900);
  const g = page.locator('[data-desconto-modos]');
  await expect(g.getByRole('button', { name: 'Sem desconto', exact: true })).toHaveText('Nenhum');
  await expect(g.getByRole('button', { name: 'Desconto percentual', exact: true })).toHaveText('%');
  await expect(g.getByRole('button', { name: 'Desconto em reais', exact: true })).toHaveText('R$');
});

test('Divisão Pix + Dinheiro: soma diferente do total bloqueia Finalizar; fechando, 2 formas no comprovante e 2 lançamentos no dia', async ({ page }) => {
  const n = Number(sufixoUnico().slice(-4));
  const preco = 20000 + 3 * n; // preço único do teste: Pix = 7000 + n e Dinheiro = 13000 + 2n (nenhum é constante)
  const pix = 7000 + n;
  const dinheiro = preco - pix;
  const api = await irAoFechamento(page, 'light', preco);
  const finalizar = page.getByRole('main').getByRole('button', { name: 'Finalizar', exact: true });
  await formas(page).getByRole('button', { name: 'Pix' }).click();
  await page.getByRole('button', { name: 'Adicionar outra forma' }).click();
  const v1 = page.getByRole('textbox', { name: 'Valor da forma 1' });
  const v2 = page.getByRole('textbox', { name: 'Valor da forma 2' });
  await expect(page.locator('[data-linha-pagamento]')).toHaveCount(2);
  await expect(page.getByRole('combobox', { name: 'Forma 1' })).toHaveValue('pix');
  const txt = (c: number) => `${Math.floor(c / 100)},${String(c % 100).padStart(2, '0')}`;
  // D-G19/C6: acrescentar a 2ª forma divide o total igualmente (resto de centavos na última).
  await expect(v1).toHaveValue(txt(Math.floor(preco / 2)));
  await expect(v2).toHaveValue(txt(preco - Math.floor(preco / 2)));
  await expect(finalizar).toBeEnabled();
  await v1.fill(txt(pix));
  // Soma diferente do total: bloqueia e explica.
  await v2.fill('1,00');
  await expect(finalizar).toBeDisabled();
  await expect(page.locator('[data-situacao-pagamento]')).toContainText(/Falta R\$/);
  await v2.fill(txt(dinheiro + 500));
  await expect(finalizar).toBeDisabled();
  await expect(page.locator('[data-situacao-pagamento]')).toContainText(/Passou R\$/);
  await v2.fill(txt(dinheiro));
  await expect(finalizar).toBeEnabled();
  await expect(page.locator('[data-financeiro-hoje]')).toContainText('Entra no financeiro hoje');
  await finalizar.click();
  await expect(page.getByText(/^Venda \d+/).first()).toBeVisible();
  await expect(page.getByText(/^Pix · /)).toContainText(txt(pix));
  await expect(page.getByText(/^Dinheiro · /)).toContainText(txt(dinheiro));

  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const { lancamentos } = (await (await api.get(`/financeiro/extrato?data=${hoje}`)).json()) as {
    lancamentos: { origem_tipo: string; valor_centavos: number; forma_pagamento: string | null; tipo: string }[];
  };
  const doTeste = lancamentos.filter(
    (l) =>
      l.origem_tipo === 'venda' &&
      l.tipo === 'entrada' &&
      ((l.forma_pagamento === 'pix' && l.valor_centavos === pix) || (l.forma_pagamento === 'dinheiro' && l.valor_centavos === dinheiro)),
  );
  expect(doTeste.map((l) => l.forma_pagamento).sort(), '2 lançamentos (1 por forma) no extrato do dia').toEqual(['dinheiro', 'pix']);
});

test('Voltar a 1 forma remove as extras e a forma da 1ª linha leva o total', async ({ page }) => {
  await irAoFechamento(page, 'light', 9900);
  await formas(page).getByRole('button', { name: 'Débito' }).click();
  await page.getByRole('button', { name: 'Adicionar outra forma' }).click();
  await page.getByRole('textbox', { name: 'Valor da forma 1' }).fill('10,00');
  await expect(page.getByRole('combobox', { name: 'Forma 1' })).toHaveValue('debito');
  await page.getByRole('button', { name: 'Voltar a uma forma só' }).click();
  await expect(page.locator('[data-linha-pagamento]')).toHaveCount(0);
  await expect(formas(page).getByRole('button', { name: 'Débito' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-financeiro-hoje]')).toContainText('99,00');
});

async function medir(page: Page, rotulo: string, dividido: boolean) {
  const m = await page.evaluate(() => {
    const raiz = document.documentElement;
    const cortados = [...document.querySelectorAll('main *')]
      .filter((e) => e.children.length === 0 && (e.textContent ?? '').trim() !== '' && !(e instanceof HTMLInputElement))
      .filter((e) => e.scrollWidth > e.clientWidth + 1)
      .map((e) => (e.textContent ?? '').trim().slice(0, 30));
    const botoesCortados = [...document.querySelectorAll('main button')]
      .filter((b) => b.scrollWidth > b.clientWidth + 1)
      .map((b) => (b.textContent ?? '').trim().slice(0, 30));
    return { transbordo: raiz.scrollWidth - raiz.clientWidth, cortados, botoesCortados };
  });
  expect(m.transbordo, `${rotulo}: rolagem horizontal`).toBeLessThanOrEqual(0);
  expect(m.cortados, `${rotulo}: textos cortados`).toEqual([]);
  expect(m.botoesCortados, `${rotulo}: botões cortados`).toEqual([]);
  // L-0015: rolado até o fim, o rodapé fixo não cobre o último campo/botão da seção Pagamento.
  await page.getByRole('button', { name: 'Voltar ao carrinho' }).scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    document.querySelector('[data-rodape-fixo]')?.scrollIntoView({ block: 'end' });
    document.querySelectorAll('main, [data-scroll]').forEach((e) => ((e as HTMLElement).scrollTop = (e as HTMLElement).scrollHeight));
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  const g = await page.evaluate(() => {
    const rodape = document.querySelector('[data-rodape-fixo]')!.getBoundingClientRect();
    const alvos = [...document.querySelectorAll('[data-secao="Pagamento"] button, [data-secao="Pagamento"] input, [data-secao="Pagamento"] p, [data-secao="Pagamento"] div')]
      .filter((e) => e.children.length === 0 || e.matches('button, input'))
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.height > 0);
    const ultimoFim = Math.max(...alvos.map((r) => r.bottom));
    const voltar = [...document.querySelectorAll('main button')].find((b) => /Voltar ao carrinho/.test(b.textContent ?? ''))!.getBoundingClientRect();
    return { rodapeTopo: rodape.top, ultimoFim, voltarFim: voltar.bottom, janela: window.innerHeight };
  });
  expect(g.ultimoFim, `${rotulo}: último elemento do Pagamento acima do rodapé fixo`).toBeLessThanOrEqual(g.rodapeTopo + 1);
  expect(g.voltarFim, `${rotulo}: Voltar visível`).toBeLessThanOrEqual(g.janela + 1);
  void dividido;
}

for (const tema of TEMAS) {
  test(`360x640 (tema ${tema}): padrão e dividido sem rolagem horizontal, rótulos inteiros, rodapé não cobre; capturas`, async ({ page }) => {
    await irAoFechamento(page, tema, 9900);
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
    await formas(page).getByRole('button', { name: 'Pix' }).click();
    await medir(page, `${tema} padrão`, false);
    await page.screenshot({ path: `D:/apps/_scratch/vendas-capturas/VF-B3/padrao-${tema}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Adicionar outra forma' }).click();
    await page.getByRole('textbox', { name: 'Valor da forma 1' }).fill('40,00');
    await medir(page, `${tema} dividido`, true);
    await page.screenshot({ path: `D:/apps/_scratch/vendas-capturas/VF-B3/dividido-${tema}.png`, fullPage: true });
  });
}
