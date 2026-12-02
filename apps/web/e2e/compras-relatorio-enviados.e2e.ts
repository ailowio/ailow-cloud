import { mkdirSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S34 · D10, D14, D-G5 (plano aprimoramentos-geral-2026-12-01): o relatório de compras mostra o pedido ENVIADO com o
// selo "A receber" e o RECEBIDO com "Recebido"; tocar abre a ficha do pedido com os itens. 360×640, 2 temas.
// Dados próprios com nome único (L-0025); os dois pedidos são criados e consultados no mesmo mês (L-0045/L-0049).
const TEMAS = ['light', 'dark'] as const;
const PASTA = process.env.E2E_CAPTURAS;

async function usarTema(page: Page, tema: (typeof TEMAS)[number]) {
  await page.evaluate((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
}

async function textoCabe(el: Locator, rotulo: string) {
  const m = await el.evaluate((e) => {
    const c = e.closest('[data-pedido], [data-itens-pedido]')?.getBoundingClientRect();
    const r = e.getBoundingClientRect();
    return { sw: e.scrollWidth, cw: e.clientWidth, dentro: !c || (r.left >= c.left - 0.5 && r.right <= c.right + 0.5), vazio: r.width === 0 };
  });
  expect(m.vazio, `${rotulo}: elemento sem largura`).toBe(false);
  expect(m.sw, `${rotulo}: scrollWidth ${m.sw} > clientWidth ${m.cw}`).toBeLessThanOrEqual(m.cw);
  expect(m.dentro, `${rotulo}: saiu do cartão`).toBe(true);
}

async function semRolagemLateral(page: Page, rotulo: string) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(m.sw, `${rotulo}: scrollWidth ${m.sw} > ${m.cw}`).toBeLessThanOrEqual(m.cw);
}

test('S34: relatório mostra enviado (A receber) e recebido (Recebido) e abre a ficha ao tocar', async ({ page }) => {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const pecaA = await criarPeca(api, `${sufixo}1`, 5);
  const pecaB = await criarPeca(api, `${sufixo}2`, 5);
  const nomeForn = `Fornecedor relatório ${sufixo}`;
  const forn = await api.post('/fornecedores', { data: { nome: nomeForn, whatsapp: `11955${sufixo.slice(0, 6)}`, cnpj: null } });
  expect(forn.status(), 'fornecedor').toBe(201);
  const { id: fornecedor_id } = (await forn.json()) as { id: string };

  async function criar(peca: typeof pecaA, qtd: number, custo: number) {
    const r = await api.post('/compras', { data: { fornecedor_id, itens: [{ sku_id: peca.skuId, quantidade: qtd, custo_centavos: custo }] } });
    expect(r.status(), 'pedido (rascunho)').toBe(201);
    const { id, numero } = (await r.json()) as { id: string; numero: number };
    expect((await api.post(`/compras/${id}/enviar`)).ok(), 'enviado').toBe(true);
    return { id, numero };
  }

  // Enviado: 2 × R$ 40,00 = R$ 80,00. Recebido: 3 × R$ 25,00 = R$ 75,00.
  const enviado = await criar(pecaA, 2, 4000);
  const recebido = await criar(pecaB, 3, 2500);
  const rec = await api.post(`/compras/${recebido.id}/receber`, { data: { parcelas: [{ valor_centavos: 7500, vencimento: '2027-12-31' }] } });
  expect(rec.status(), 'recebido').toBe(200);

  const pasta = PASTA ? `${PASTA}` : null;
  if (pasta) mkdirSync(pasta, { recursive: true });

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Compras' }).click();
  await page.getByRole('button', { name: /Relat/ }).click();

  for (const tema of TEMAS) {
    await usarTema(page, tema);
    const cardEnv = page.locator('[data-pedido]').filter({ hasText: `Pedido ${enviado.numero}` }).first();
    const cardRec = page.locator('[data-pedido]').filter({ hasText: `Pedido ${recebido.numero}` }).first();
    await expect(cardEnv, 'D10: o enviado aparece no relatório').toBeVisible();
    await expect(cardRec).toBeVisible();
    await expect(cardEnv.locator('[data-selo-status]')).toHaveText('A receber');
    await expect(cardRec.locator('[data-selo-status]')).toHaveText('Recebido');
    await expect(cardEnv.locator('[data-pedido-total]')).toContainText('80,00');
    await expect(cardRec.locator('[data-pedido-total]')).toContainText('75,00');
    await expect(page.locator('[data-relatorio-a-receber]')).toBeVisible();
    for (const [nome, el] of [
      ['envNumero', cardEnv.locator('[data-pedido-numero]')],
      ['envFornecedor', cardEnv.locator('[data-pedido-fornecedor]')],
      ['envItens', cardEnv.locator('[data-pedido-itens]')],
      ['envSelo', cardEnv.locator('[data-selo-status]')],
      ['recSelo', cardRec.locator('[data-selo-status]')],
      ['recItens', cardRec.locator('[data-pedido-itens]')],
    ] as const) {
      await textoCabe(el, `relatorio/${tema}/${nome}`);
    }
    await semRolagemLateral(page, `relatorio/${tema}`);
    if (pasta) await page.screenshot({ path: `${pasta}/relatorio-${tema}.png` });

    // D14: tocar abre a mesma ficha da lista de Pedidos, com os itens, subtotal e total.
    for (const [card, ped, peca, qtd, unit, sub] of [
      [cardEnv, enviado, pecaA, 2, '40,00', '80,00'],
      [cardRec, recebido, pecaB, 3, '25,00', '75,00'],
    ] as const) {
      await card.click();
      await expect(page.locator(`[data-ficha-pedido="${ped.numero}"]`)).toBeVisible();
      const item = page.locator(`[data-item-pedido="${peca.codigo}"]`);
      await expect(item).toBeVisible();
      await expect(item).toContainText(`${qtd} × R$ ${unit}`);
      await expect(item).toContainText(`Subtotal R$ ${sub}`);
      await expect(page.locator('[data-total-pedido]')).toContainText(`Total R$ ${sub}`);
      await expect(page.getByText(nomeForn).first()).toBeVisible();
      await textoCabe(item, `ficha/${tema}/${peca.codigo}`);
      await semRolagemLateral(page, `ficha/${tema}/${ped.numero}`);
      if (pasta) await page.screenshot({ path: `${pasta}/ficha-${ped.numero === enviado.numero ? 'enviado' : 'recebido'}-${tema}.png` });
      await page.getByRole('button', { name: 'Voltar ao relatório' }).click();
      await expect(card).toBeVisible();
    }
  }

  // O cabeçalho de recebidos e o de "A receber" existem separados (a soma é provada na integração, que isola a empresa).
  await expect(page.locator('[data-relatorio-recebido]')).toBeVisible();
});
