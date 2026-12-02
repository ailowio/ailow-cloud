import { expect, test, type Page } from '@playwright/test';
import { hojeEmSaoPaulo } from '../src/lib/datas';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S35 · D11, D12, D13: Receber pedido (Compras > Pedidos). Pedido de R$ 96,00 com fornecedor de nome único (L-0025).
// D12: acrescentar parcela redivide o total (96 => 48 + 48). D11: mudar a data de uma parcela grava e não é
// desfeita ao mexer nas outras. D13: o ícone do calendário (toque no centro) abre o seletor e grava.
// Datas relativas ao "hoje" do teste (L-0045), lidas do próprio campo.
test.use({ hasTouch: true });

const TEMAS = ['light', 'dark'] as const;
const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Escolher o dia' });

function dmaParaIso(dma: string): string {
  const [d, m, a] = dma.split('/');
  return `${a}-${m}-${d}`;
}

/** Abre o seletor da parcela `i` (0-based) pelo ícone (toque no centro) ou pelo corpo do campo e escolhe o dia. */
async function escolherDia(page: Page, i: number, dia: number, via: 'icone' | 'corpo') {
  if (via === 'icone') {
    const caixa = (await page.getByRole('button', { name: 'Abrir calendário' }).nth(i).boundingBox())!;
    await page.touchscreen.tap(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
  } else {
    await page.getByRole('textbox', { name: /Vencimento/ }).nth(i).tap();
  }
  await expect(dialogo(page)).toBeVisible();
  await page.waitForTimeout(400);
  await dialogo(page)
    .locator('.mantine-DatePicker-day:not([data-outside]):not([data-disabled])')
    .getByText(String(dia), { exact: true })
    .tap();
  await expect(dialogo(page)).toBeHidden();
}

for (const tema of TEMAS) {
  test(`receber pedido de R$ 96: acrescentar redivide 48+48; data muda pelo icone e pelo corpo e grava (360x640, ${tema})`, async ({ page }) => {
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    const peca = await criarPeca(api, s, 2);
    const forn = await api.post('/fornecedores', { data: { nome: `Forn S35 ${s}`, whatsapp: `11966${s.slice(0, 6)}`, cnpj: null } });
    expect(forn.status(), 'fornecedor').toBe(201);
    const { id: fornecedor_id } = (await forn.json()) as { id: string };
    const ped = await api.post('/compras', { data: { fornecedor_id, itens: [{ sku_id: peca.skuId, quantidade: 2, custo_centavos: 4800 }] } });
    expect(ped.status(), 'pedido').toBe(201);
    const { id: pedidoId, numero } = (await ped.json()) as { id: string; numero: number };
    expect((await api.post(`/compras/${pedidoId}/enviar`)).ok(), 'enviado').toBe(true);

    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Compras' }).click();
    await page.getByRole('button', { name: /Pedidos/ }).click();
    await page.getByRole('button', { name: new RegExp(`Pedido ${numero} · `) }).click();
    await page.getByRole('button', { name: 'Receber pedido' }).click();

    const valores = page.getByLabel('Valor da parcela');
    const datas = page.getByRole('textbox', { name: /Vencimento/ });
    await expect(valores).toHaveValue('96,00');

    // D12: acrescentar redivide igualmente.
    await page.getByRole('button', { name: 'Adicionar parcela' }).click();
    await expect(valores).toHaveCount(2);
    await expect(valores.nth(0)).toHaveValue('48,00');
    await expect(valores.nth(1)).toHaveValue('48,00');

    // D11/D13: mudar a data da 1ª parcela pelo ÍCONE; a 2ª não pode mexer nem desfazer.
    const data2Antes = await datas.nth(1).inputValue();
    const hoje = Number(hojeEmSaoPaulo().slice(8, 10));
    const dia1 = hoje === 8 ? 9 : 8;
    await escolherDia(page, 0, dia1, 'icone');
    const data1 = await datas.nth(0).inputValue();
    expect(data1.slice(0, 2), 'dia da parcela 1 gravado pelo ícone').toBe(String(dia1).padStart(2, '0'));
    await expect(datas.nth(1), 'parcela 2 intacta').toHaveValue(data2Antes);

    // Mudar a data da 2ª pelo CORPO do campo; a 1ª continua.
    const dia2 = Number(data2Antes.slice(0, 2)) === 22 ? 23 : 22;
    await escolherDia(page, 1, dia2, 'corpo');
    await expect(datas.nth(1)).toHaveValue(`${String(dia2).padStart(2, '0')}${data2Antes.slice(2)}`);
    await expect(datas.nth(0), 'parcela 1 continua').toHaveValue(data1);
    await expect(valores.nth(0)).toHaveValue('48,00');

    // Layout e screenshot (L-0015).
    const m = await page.evaluate(() => {
      const raiz = document.documentElement;
      const cortados = [...document.querySelectorAll('main button, main input')].filter((e) => e.scrollWidth > e.clientWidth + 1).length;
      return { transbordo: raiz.scrollWidth - raiz.clientWidth, cortados };
    });
    expect(m.transbordo, 'rolagem horizontal').toBeLessThanOrEqual(0);
    expect(m.cortados, 'controles cortados').toBe(0);
    await page.screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/S35/receber-parcelas-${tema}.png`, fullPage: true });

    // Remover redivide (volta a 1 parcela com o total) e acrescentar de novo => 48 + 48.
    await page.getByRole('button', { name: 'Remover parcela' }).first().click();
    await expect(valores).toHaveCount(1);
    await expect(valores.nth(0)).toHaveValue('96,00');
    await page.getByRole('button', { name: 'Adicionar parcela' }).click();
    await expect(valores.nth(1)).toHaveValue('48,00');
    // Datas de novo: re-escolhe as duas (a 1ª ficou com o dia escolhido; a nova vem +1 mês da data de hoje).
    const dia3 = dia2 === 10 ? 11 : 10; // o mesmo mês da parcela que ficou: outro dia, senão há vencimento duplicado
    await escolherDia(page, 1, dia3, 'icone');
    const iso1 = dmaParaIso(await datas.nth(0).inputValue());
    const iso2 = dmaParaIso(await datas.nth(1).inputValue());

    await page.getByRole('button', { name: 'Confirmar recebimento' }).click();
    await expect(page.getByText(/Pedido recebido/)).toBeVisible();

    const { contas } = (await (await api.get('/financeiro/contas-a-pagar')).json()) as {
      contas: { origem_tipo: string; origem_id: string | null; valor_centavos: number; vencimento: string }[];
    };
    const doPedido = contas.filter((c) => c.origem_tipo === 'compra' && c.origem_id === pedidoId);
    expect(doPedido, '2 contas a pagar').toHaveLength(2);
    expect(doPedido.map((c) => c.valor_centavos).sort(), '48 + 48').toEqual([4800, 4800]);
    expect(doPedido.map((c) => String(c.vencimento).slice(0, 10)).sort(), 'datas escolhidas').toEqual([iso1, iso2].sort());
  });
}
