import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S22 · E4 · D-G9 (plano aprimoramentos-geral-2026-12-01): a venda à vista aparece em Contas a receber › Recebidas
// (título "Venda N · cliente", selo "Recebida"), não em "A receber"; tocar abre o detalhe da venda (S21). A receita
// manual em aberto segue em "A receber". 360×640 nos 2 temas, sem rolagem lateral (L-0015). Dados com nome único (L-0025).
test.use({ hasTouch: true });

const TEMAS = ['dark', 'light'] as const;
const PASTA_SHOTS = 'D:/apps/_scratch/aprimoramento-geral/shots/S22';

async function semEstouroDaLista(page: Page, onde: string) {
  const m = await page.evaluate(() => {
    const largura = document.documentElement.clientWidth;
    const cartoes = [...document.querySelectorAll<HTMLElement>('[data-recebida]')];
    const rotulos = [...document.querySelectorAll<HTMLElement>('[role="radiogroup"] label, [data-recebida] *')];
    return {
      sw: document.documentElement.scrollWidth,
      cw: largura,
      cartoes: cartoes.length,
      maiorFimCartao: Math.max(0, ...cartoes.map((c) => c.getBoundingClientRect().right)),
      cartaoCortado: cartoes.some((c) => c.scrollWidth > c.clientWidth),
      textoCortado: rotulos.some((e) => e.scrollWidth > e.clientWidth + 1),
    };
  });
  expect(m.sw, `${onde}: rolagem lateral da página`).toBeLessThanOrEqual(m.cw);
  expect(m.cartoes, `${onde}: cartões de recebida`).toBeGreaterThan(0);
  expect(m.maiorFimCartao, `${onde}: cartão dentro da tela`).toBeLessThanOrEqual(m.cw);
  expect(m.cartaoCortado, `${onde}: cartão sem corte`).toBe(false);
  expect(m.textoCortado, `${onde}: texto sem corte`).toBe(false);
}

for (const tema of TEMAS) {
  test(`venda à vista aparece em Contas a receber › Recebidas e abre o detalhe; a receber segue só com abertas (tema ${tema})`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    const api = await entrarComoDono(page);
    const sufixo = sufixoUnico();
    const nomeCliente = `E2E ${sufixo}`;
    const celular = `119${sufixo}`;
    const peca = await criarPeca(api, sufixo, 5);
    expect((await api.post('/clientes', { data: { nome: nomeCliente, celular, aviso_lgpd: false } })).status(), 'cliente').toBe(201);
    const cat = await api.post('/categorias', { data: { nome: `Rec ${sufixo}`, atributos: [], tipo: 'financeira' } });
    expect(cat.status(), 'categoria financeira').toBe(201);
    const sinal = `Sinal de encomenda ${sufixo}`;
    const r = await api.post('/financeiro/receitas', {
      data: { descricao: sinal, categoria: `Rec ${sufixo}`, valor_centavos: 8_000, vencimento: '2031-03-10', forma_pagamento: null, paga: false },
    });
    expect(r.status(), 'receita manual em aberto').toBe(201);

    // Venda à vista pela tela (mesmo fluxo dos outros E2E de venda deste branch).
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Vendas' }).click();
    await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/C1: a Nova venda abre no Catálogo
    await page.getByLabel('Buscar').fill(peca.codigo);
    await page.locator('[data-toque="peca"]', { hasText: peca.codigo }).click();
    await page.getByRole('button', { name: 'Finalizar', exact: true }).click();
    await page.getByLabel('Celular do cliente').fill(celular);
    await expect(page.getByText(nomeCliente)).toBeVisible();
    await page.getByRole('button', { name: 'Pix' }).click();
    await page.getByRole('button', { name: 'Finalizar' }).click();
    await expect(page.getByText(/^Venda \d+/).first()).toBeVisible();
    const numero = Number((await page.getByText(/^Venda \d+/).first().innerText()).replace(/\D/g, ''));

    // Prova pela API: o lançamento da venda está pago e fora da lista de abertas (o total a receber não o soma).
    const abertas = (await (await api.get('/financeiro/contas-a-receber')).json()) as { contas: { origem_tipo: string; descricao: string | null }[] };
    expect(abertas.contas.some((c) => c.descricao === `Venda ${numero}`), 'venda fora das abertas').toBe(false);
    const recebidasApi = (await (await api.get('/financeiro/contas-a-receber?situacao=recebidas')).json()) as {
      contas: { venda_numero: number | null; cliente_nome: string | null; status: string; valor_centavos: number }[];
    };
    expect(recebidasApi.contas.find((c) => c.venda_numero === numero)).toMatchObject({ status: 'pago', cliente_nome: nomeCliente, valor_centavos: 9_900 });

    await abrirInicio(page);
    await page.getByRole('button', { name: 'Financeiro' }).first().click();
    await page.getByRole('button', { name: 'Contas a receber' }).click();
    await expect(page.getByRole('heading', { name: 'Contas a receber', level: 1 })).toBeVisible();

    // A receber (padrão): a receita manual está; a venda à vista não.
    await page.getByLabel('Buscar conta', { exact: true }).fill(sufixo);
    await expect(page.locator('.ailow-cartao').filter({ hasText: sinal })).toHaveCount(1);
    await expect(page.locator('.ailow-cartao').filter({ hasText: `Venda ${numero} ·` })).toHaveCount(0);

    // Recebidas: a venda, com selo e cliente; a receita manual em aberto não.
    await page.locator('label', { hasText: 'Recebidas' }).click();
    await expect(page.locator('[data-mes-recebidas]')).toBeVisible();
    await page.getByLabel('Buscar recebida', { exact: true }).fill(sufixo);
    const cartao = page.locator('[data-recebida]').filter({ hasText: `Venda ${numero} · ${nomeCliente}` });
    await expect(cartao).toHaveCount(1);
    await expect(cartao).toContainText('Recebida');
    await expect(cartao).toContainText('Pix');
    await expect(cartao).toContainText('R$ 99,00');
    await expect(page.locator('[data-recebida]').filter({ hasText: sinal })).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
    await semEstouroDaLista(page, 'recebidas');
    await page.screenshot({ path: `${PASTA_SHOTS}/recebidas-${tema}.png` });

    // Mês anterior não traz a venda de hoje; o seguinte está bloqueado no mês corrente.
    await expect(page.getByRole('button', { name: 'Mês seguinte' })).toBeDisabled();
    await page.getByRole('button', { name: 'Mês anterior' }).click();
    await expect(page.locator('[data-recebida]').filter({ hasText: `Venda ${numero} ·` })).toHaveCount(0);
    await page.getByRole('button', { name: 'Mês seguinte' }).click();
    await page.getByLabel('Buscar recebida', { exact: true }).fill(sufixo);
    await expect(cartao).toHaveCount(1);

    // Tocar abre o detalhe da venda (S21).
    await cartao.click();
    const det = page.locator('[data-detalhe-conta]');
    await expect(det).toBeVisible();
    await expect(det).toContainText(nomeCliente);
    await expect(det).toContainText(`Peça E2E ${sufixo}`);
    await expect(det).toContainText('R$ 99,00');
    const sw = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(sw[0], 'rolagem lateral com o detalhe aberto').toBeLessThanOrEqual(sw[1] as number);
    await page.screenshot({ path: `${PASTA_SHOTS}/detalhe-venda-${tema}.png` });
  });
}
