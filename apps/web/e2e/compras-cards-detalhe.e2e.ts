import { mkdirSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S33 · D7, D8, D9 (plano aprimoramentos-geral-2026-12-01): detalhe do pedido completo, card do pedido e card do
// fornecedor, a 360×640 nos 2 temas. Dados próprios com nome único (L-0025); tudo medido no DOM (L-0015, L-0017).
const TEMAS = ['light', 'dark'] as const;
const PASTA = process.env.E2E_CAPTURAS;

async function usarTema(page: Page, tema: (typeof TEMAS)[number]) {
  await page.evaluate((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
}

/** Texto não cortado (scrollWidth ≤ clientWidth do próprio elemento) e dentro do cartão que o contém. */
async function textoCabe(el: Locator, rotulo: string) {
  const m = await el.evaluate((e) => {
    const c = e.closest('[data-pedido], [data-fornecedor], [data-itens-pedido]')?.getBoundingClientRect();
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

async function contrasteDoSelo(selo: Locator): Promise<number> {
  return selo.evaluate((e) => {
    const lum = (css: string) => {
      const [r, g, b] = (css.match(/[\d.]+/g) ?? ['0', '0', '0']).slice(0, 3).map((v) => {
        const c = Number(v) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
    };
    const est = getComputedStyle(e);
    const [a, b] = [lum(est.color), lum(est.backgroundColor)].sort((x, y) => y - x);
    return ((a ?? 0) + 0.05) / ((b ?? 0) + 0.05);
  });
}

test('S33: card do pedido, detalhe com itens completos e card do fornecedor (360 px, 2 temas)', async ({ page }) => {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const pecaA = await criarPeca(api, `${sufixo}1`, 5);
  const pecaB = await criarPeca(api, `${sufixo}2`, 5);
  const nomeForn = `Fornecedor E2E de nome bem comprido para quebrar linha ${sufixo}`;
  const forn = await api.post('/fornecedores', { data: { nome: nomeForn, whatsapp: `11966${sufixo.slice(0, 6)}`, cnpj: '12345678000195' } });
  expect(forn.status(), 'fornecedor').toBe(201);
  const { id: fornecedor_id } = (await forn.json()) as { id: string };

  // 2 itens: 3 × R$ 40,00 = R$ 120,00 e 2 × R$ 25,50 = R$ 51,00; total R$ 171,00; 5 peças.
  const ped = await api.post('/compras', {
    data: {
      fornecedor_id,
      itens: [
        { sku_id: pecaA.skuId, quantidade: 3, custo_centavos: 4000 },
        { sku_id: pecaB.skuId, quantidade: 2, custo_centavos: 2550 },
      ],
    },
  });
  expect(ped.status(), 'pedido (rascunho)').toBe(201);
  const { id: pedidoId, numero } = (await ped.json()) as { id: string; numero: number };
  const corDe = (s: string) => `Cor${s.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string)}`;

  // O envio abre o WhatsApp em outra aba; aqui só o status "enviado" interessa.
  expect((await api.post(`/compras/${pedidoId}/enviar`)).ok(), 'pedido enviado').toBe(true);

  const pasta = PASTA ? `${PASTA}` : null;
  if (pasta) mkdirSync(pasta, { recursive: true });

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Compras' }).click();
  await page.getByRole('button', { name: /Pedidos/ }).click();

  for (const tema of TEMAS) {
    await usarTema(page, tema);
    // A recarga mantém a rota; a lista é paginada e o banco do E2E acumula pedidos: acha o seu pela busca (fornecedor
    // de nome único), sem depender de página nem de ordem (L-0025). O cartão é o do próprio número (nome acessível).
    const acharCard = async () => {
      await page.getByLabel('Buscar pedido').fill(sufixo);
      return page.locator('[data-pedido]').filter({ has: page.locator('[data-pedido-numero]', { hasText: new RegExp(`^Pedido ${numero}$`) }) });
    };
    const card = await acharCard();
    await expect(card).toHaveCount(1);
    await expect(card).toBeVisible();
    await expect(card.locator('[data-pedido-numero]')).toHaveText(`Pedido ${numero}`);
    await expect(card.locator('[data-pedido-fornecedor]')).toHaveText(nomeForn);
    await expect(card.locator('[data-pedido-itens]')).toContainText('2 itens · 5 peças');
    await expect(card.locator('[data-pedido-total]')).toContainText('171,00');
    const selo = card.locator('[data-selo-status]');
    await expect(selo).toHaveText('Enviado');
    expect(await contrasteDoSelo(selo), `${tema}: contraste do selo (AA ≥ 4,5)`).toBeGreaterThanOrEqual(4.5);
    for (const [nome, el] of [
      ['número', card.locator('[data-pedido-numero]')],
      ['fornecedor', card.locator('[data-pedido-fornecedor]')],
      ['itens', card.locator('[data-pedido-itens]')],
      ['total', card.locator('[data-pedido-total]')],
      ['selo', selo],
    ] as const) {
      await textoCabe(el, `lista/${tema}/${nome}`);
    }
    await semRolagemLateral(page, `lista/${tema}`);
    if (pasta) await page.screenshot({ path: `${pasta}/lista-${tema}.png` });

    // Toque abre o detalhe.
    await card.click();
    await expect(page.locator(`[data-ficha-pedido="${numero}"]`)).toBeVisible();
    for (const [peca, nomeProduto, qtd, unit, sub] of [
      [pecaA, `Peça E2E ${sufixo}1`, 3, '40,00', '120,00'],
      [pecaB, `Peça E2E ${sufixo}2`, 2, '25,50', '51,00'],
    ] as const) {
      const item = page.locator(`[data-item-pedido="${peca.codigo}"]`);
      await expect(item, `item ${peca.codigo}`).toBeVisible();
      await expect(item).toContainText(nomeProduto);
      await expect(item).toContainText(corDe(peca === pecaA ? `${sufixo}1` : `${sufixo}2`));
      await expect(item).toContainText('M');
      await expect(item).toContainText(`${qtd} × R$ ${unit}`);
      await expect(item).toContainText(`Subtotal R$ ${sub}`);
      await textoCabe(item, `detalhe/${tema}/${peca.codigo}`);
    }
    await expect(page.locator('[data-total-pedido]')).toContainText('Total R$ 171,00');
    await expect(page.getByText(nomeForn).first()).toBeVisible();
    await semRolagemLateral(page, `detalhe/${tema}`);
    if (pasta) await page.screenshot({ path: `${pasta}/detalhe-${tema}.png` });
    await page.getByRole('button', { name: 'Voltar aos pedidos' }).click();
    await acharCard();
    await expect(card).toBeVisible();
  }

  // D9: card do fornecedor no mesmo estilo (nome sem corte, WhatsApp formatado, CNPJ formatado).
  for (const tema of TEMAS) {
    await page.goto('/compras/fornecedores');
    await usarTema(page, tema);
    // A lista é paginada e o banco do E2E acumula fornecedores: acha o seu pela busca (nome único).
    await page.getByLabel('Buscar fornecedor').fill(sufixo);
    const cartao = page.locator('[data-fornecedor]').filter({ hasText: nomeForn }).first();
    await expect(cartao).toBeVisible();
    await expect(cartao.locator('[data-fornecedor-nome]')).toHaveText(nomeForn);
    await expect(cartao.locator('[data-fornecedor-whatsapp]')).toHaveText(/^\(11\) 9\d{4}-\d{4}$/);
    await expect(cartao.locator('[data-fornecedor-cnpj]')).toHaveText('CNPJ 12.345.678/0001-95');
    for (const [nome, el] of [
      ['nome', cartao.locator('[data-fornecedor-nome]')],
      ['whatsapp', cartao.locator('[data-fornecedor-whatsapp]')],
      ['cnpj', cartao.locator('[data-fornecedor-cnpj]')],
    ] as const) {
      await textoCabe(el, `fornecedores/${tema}/${nome}`);
    }
    await semRolagemLateral(page, `fornecedores/${tema}`);
    if (pasta) await page.screenshot({ path: `${pasta}/fornecedores-${tema}.png` });
  }
});
