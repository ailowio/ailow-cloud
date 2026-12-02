import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S20 · E1 (plano aprimoramentos-geral-2026-12-01): em Contas a pagar a parcela de compra mostra
// "Pedido N · Fornecedor X" (e "parcela 1/2"); o nome do fornecedor quebra linha, nunca é truncado (D23).
// 360×640 nos 2 temas. Dados próprios com nome único (L-0025); a prova do texto vem do DOM do navegador (L-0017).
test.use({ hasTouch: true });

const TEMAS = ['dark', 'light'] as const;
const PASTA_SHOTS = 'D:/apps/_scratch/aprimoramento-geral/shots/S20';

async function abrirContasAPagar(page: Page) {
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Financeiro' }).first().click();
  await page.getByRole('button', { name: 'Contas a pagar' }).click();
  await expect(page.getByRole('heading', { name: 'Contas a pagar', level: 1 })).toBeVisible();
}

for (const tema of TEMAS) {
  test(`Contas a pagar mostra "Pedido N · Fornecedor X" sem estourar a 360 px (tema ${tema})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    const api = await entrarComoDono(page);
    const sufixo = sufixoUnico();
    const peca = await criarPeca(api, sufixo, 2);
    // Nome longo de propósito: tem de aparecer inteiro (quebrando linha), sem rolagem lateral.
    const nomeForn = `Confecções Maria das Graças e Filhos ${sufixo} Ltda`;
    const forn = await api.post('/fornecedores', { data: { nome: nomeForn, whatsapp: `11977${sufixo.slice(0, 6)}`, cnpj: null } });
    expect(forn.status(), 'fornecedor').toBe(201);
    const { id: fornecedor_id } = (await forn.json()) as { id: string };
    const ped = await api.post('/compras', { data: { fornecedor_id, itens: [{ sku_id: peca.skuId, quantidade: 2, custo_centavos: 4000 }] } });
    expect(ped.status(), 'pedido').toBe(201);
    const { id: pedidoId, numero } = (await ped.json()) as { id: string; numero: number };
    expect((await api.post(`/compras/${pedidoId}/enviar`)).ok(), 'enviado').toBe(true);
    const rec = await api.post(`/compras/${pedidoId}/receber`, {
      data: {
        parcelas: [
          { valor_centavos: 5000, vencimento: '2031-01-10' },
          { valor_centavos: 3000, vencimento: '2031-02-10' },
        ],
      },
    });
    expect(rec.ok(), 'recebido com 2 parcelas').toBe(true);

    await abrirContasAPagar(page);
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
    await page.getByLabel('Buscar conta', { exact: true }).fill(sufixo);

    const titulo = `Pedido ${numero} · ${nomeForn}`;
    const cartoes = page.locator('section[aria-label] .ailow-cartao').filter({ hasText: nomeForn });
    await expect(cartoes).toHaveCount(2);
    for (const t of await page.locator('[data-conta-titulo]').filter({ hasText: nomeForn }).all()) {
      await expect(t).toHaveText(titulo);
    }
    await expect(cartoes.first()).toContainText('parcela 1/2');
    await expect(cartoes.nth(1)).toContainText('parcela 2/2');

    // Nada cortado: o título cabe no cartão (quebra linha) e a página não rola para o lado (L-0015).
    const m = await page.evaluate(() => {
      const ts = [...document.querySelectorAll<HTMLElement>('[data-conta-titulo]')];
      return {
        sw: document.documentElement.scrollWidth,
        cw: document.documentElement.clientWidth,
        titulos: ts.map((t) => {
          const caixa = t.closest<HTMLElement>('.ailow-cartao');
          const r = t.getBoundingClientRect();
          const rc = caixa ? caixa.getBoundingClientRect() : r;
          return { cortado: t.scrollWidth > t.clientWidth, fimDireito: r.right, fimCartao: rc.right, linhas: Math.round(r.height / parseFloat(getComputedStyle(t).lineHeight)) };
        }),
      };
    });
    expect(m.sw, 'rolagem lateral').toBeLessThanOrEqual(m.cw);
    expect(m.titulos.length).toBeGreaterThan(0);
    for (const t of m.titulos) {
      expect(t.cortado, 'título cortado').toBe(false);
      expect(t.fimDireito, 'título dentro do cartão').toBeLessThanOrEqual(t.fimCartao);
    }
    expect(m.titulos.some((t) => t.linhas >= 2), 'o nome longo quebrou em mais de uma linha').toBe(true);

    await cartoes.first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${PASTA_SHOTS}/contas-a-pagar-compra-${tema}.png` });
  });
}

test('despesa manual em Contas a pagar continua só com a descrição', async ({ page }) => {
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const cat = await api.post('/categorias', { data: { nome: `Desp ${s}`, atributos: [], tipo: 'financeira' } });
  expect(cat.status(), 'categoria').toBe(201);
  const descricao = `Luz manual ${s}`;
  const d = await api.post('/financeiro/despesas', {
    data: { descricao, categoria: `Desp ${s}`, valor_centavos: 1234, vencimento: '2031-03-10', forma_pagamento: null, paga: false },
  });
  expect(d.status(), 'despesa').toBe(201);
  await abrirContasAPagar(page);
  await page.getByLabel('Buscar conta', { exact: true }).fill(s);
  const titulo = page.locator('[data-conta-titulo]').filter({ hasText: descricao });
  await expect(titulo).toHaveCount(1);
  await expect(titulo).toHaveText(descricao);
  await expect(page.locator('.ailow-cartao').filter({ hasText: descricao })).not.toContainText(/Pedido|parcela/);
});
