import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S21 · E2/E3 (plano aprimoramentos-geral-2026-12-01): tocar numa parcela abre o detalhe da origem.
// Compra: fornecedor, itens (cor/tamanho/qtd) e todas as parcelas do pedido. Receita manual: a própria conta.
// 360×640 nos 2 temas, sem rolagem lateral (L-0015). Dados próprios com nome único (L-0025); o texto vem do DOM (L-0017).
test.use({ hasTouch: true });

const TEMAS = ['dark', 'light'] as const;
const PASTA_SHOTS = 'D:/apps/_scratch/aprimoramento-geral/shots/S21';

async function abrirConta(page: Page, lado: 'pagar' | 'receber') {
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Financeiro' }).first().click();
  await page.getByRole('button', { name: lado === 'pagar' ? 'Contas a pagar' : 'Contas a receber' }).click();
  await expect(page.getByRole('heading', { name: lado === 'pagar' ? 'Contas a pagar' : 'Contas a receber', level: 1 })).toBeVisible();
}

async function semEstouro(page: Page, onde: string) {
  const m = await page.evaluate(() => {
    const corpo = document.querySelector<HTMLElement>('[data-detalhe-conta]');
    const caixa = corpo?.closest<HTMLElement>('.mantine-Modal-content');
    const cr = caixa?.getBoundingClientRect();
    const filhos = [...(corpo?.querySelectorAll<HTMLElement>('*') ?? [])].map((e) => e.getBoundingClientRect().right);
    return {
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
      modalSw: caixa?.scrollWidth ?? 0,
      modalCw: caixa?.clientWidth ?? 0,
      fimCaixa: cr?.right ?? 0,
      maiorFim: Math.max(0, ...filhos),
    };
  });
  expect(m.sw, `${onde}: rolagem lateral da página`).toBeLessThanOrEqual(m.cw);
  expect(m.modalSw, `${onde}: rolagem lateral do modal`).toBeLessThanOrEqual(m.modalCw);
  expect(m.maiorFim, `${onde}: conteúdo dentro do modal`).toBeLessThanOrEqual(m.fimCaixa + 1);
}

for (const tema of TEMAS) {
  test(`tocar na parcela de compra mostra fornecedor, item com cor/tamanho/qtd e as 2 parcelas (tema ${tema})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    const api = await entrarComoDono(page);
    const sufixo = sufixoUnico();
    const peca = await criarPeca(api, sufixo, 2);
    const nomeForn = `Confecções Maria das Graças e Filhos ${sufixo} Ltda`;
    const forn = await api.post('/fornecedores', { data: { nome: nomeForn, whatsapp: `11977${sufixo.slice(0, 6)}`, cnpj: null } });
    expect(forn.status(), 'fornecedor').toBe(201);
    const { id: fornecedor_id } = (await forn.json()) as { id: string };
    const ped = await api.post('/compras', { data: { fornecedor_id, itens: [{ sku_id: peca.skuId, quantidade: 3, custo_centavos: 4000 }] } });
    expect(ped.status(), 'pedido').toBe(201);
    const { id: pedidoId, numero } = (await ped.json()) as { id: string; numero: number };
    expect((await api.post(`/compras/${pedidoId}/enviar`)).ok(), 'enviado').toBe(true);
    const rec = await api.post(`/compras/${pedidoId}/receber`, {
      data: {
        parcelas: [
          { valor_centavos: 7000, vencimento: '2031-01-10' },
          { valor_centavos: 5000, vencimento: '2031-02-10' },
        ],
      },
    });
    expect(rec.ok(), 'recebido com 2 parcelas').toBe(true);

    await abrirConta(page, 'pagar');
    await page.getByLabel('Buscar conta', { exact: true }).fill(sufixo);
    const segunda = page.locator('.ailow-cartao').filter({ hasText: nomeForn }).filter({ hasText: 'parcela 2/2' });
    await expect(segunda).toHaveCount(1);
    await segunda.locator('[data-conta-detalhe]').click();

    const det = page.locator('[data-detalhe-conta]');
    await expect(det).toBeVisible();
    await expect(det).toContainText(nomeForn);
    await expect(det).toContainText(`nº ${numero}`);
    const item = det.locator('[data-origem-item]');
    await expect(item).toHaveCount(1);
    await expect(item).toContainText(`Peça E2E ${sufixo}`);
    await expect(item).toContainText(/Cor[a-j]+ · M · 3 unidades/);
    await expect(item).toContainText('R$ 40,00');
    await expect(item).toContainText('R$ 120,00');
    const parcelas = det.locator('[data-origem-parcela]');
    await expect(parcelas).toHaveCount(2);
    await expect(parcelas.nth(0)).toContainText('Parcela 1/2');
    await expect(parcelas.nth(0)).toContainText('R$ 70,00');
    await expect(parcelas.nth(1)).toContainText('Parcela 2/2 (esta)');
    await expect(parcelas.nth(1)).toContainText('R$ 50,00');
    await expect(parcelas.nth(1)).toHaveAttribute('data-atual', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);

    await semEstouro(page, 'detalhe da compra');
    await page.screenshot({ path: `${PASTA_SHOTS}/detalhe-compra-${tema}.png` });
    // Rola o modal até o fim para o screenshot das parcelas e confere de novo.
    await det.getByRole('button', { name: 'Fechar' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${PASTA_SHOTS}/detalhe-compra-fim-${tema}.png` });
    await det.getByRole('button', { name: 'Fechar' }).click();
    await expect(det).toHaveCount(0);
  });
}

for (const tema of TEMAS) {
  test(`tocar numa receita manual mostra a descrição e os dados da própria conta (tema ${tema})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    const cat = await api.post('/categorias', { data: { nome: `Rec ${s}`, atributos: [], tipo: 'financeira' } });
    expect(cat.status(), 'categoria').toBe(201);
    const descricao = `Sinal do conserto de vestido de noiva com bordado artesanal ${s}`;
    const r = await api.post('/financeiro/receitas', {
      data: { descricao, categoria: `Rec ${s}`, valor_centavos: 25_075, vencimento: '2031-03-10', forma_pagamento: null, paga: false },
    });
    expect(r.status(), 'receita').toBe(201);

    await abrirConta(page, 'receber');
    await page.getByLabel('Buscar conta', { exact: true }).fill(s);
    const cartao = page.locator('.ailow-cartao').filter({ hasText: descricao });
    await expect(cartao).toHaveCount(1);
    await cartao.locator('[data-conta-detalhe]').click();

    const det = page.locator('[data-detalhe-conta]');
    await expect(det).toBeVisible();
    await expect(det).toContainText(descricao);
    await expect(det).toContainText(`Rec ${s}`);
    await expect(det).toContainText('10/03/2031');
    await expect(det).toContainText('R$ 250,75');
    await expect(det).toContainText('Em aberto');
    await semEstouro(page, 'detalhe da receita');
    await page.screenshot({ path: `${PASTA_SHOTS}/detalhe-receita-${tema}.png` });
  });
}
