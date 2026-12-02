import { expect, test } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// VP-C2 / D-V9: no detalhe da venda (Vendas > Gerenciar) dá para reenviar o comprovante no WhatsApp com o celular
// ATUAL do cliente (corrigido depois da venda) e imprimir; venda cancelada não oferece WhatsApp.
for (const tema of ['dark', 'light'] as const) {
test(`detalhe da venda (${tema}): WhatsApp usa o celular corrigido e traz tamanho; cancelada não mostra WhatsApp`, async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const letras = s.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);
  const peca = await criarPeca(api, s, 5);
  const celularErrado = `119${s}`;
  const celularNovo = `219${s}`;
  const r = await api.post('/vendas', {
    data: {
      itens: [{ sku_id: peca.skuId, quantidade: 1 }],
      cliente: { celular: celularErrado, nome: `Zap ${letras}` },
      desconto: { tipo: 'nenhum' },
      pagamentos: [{ forma: 'pix', valor_centavos: 9900 }],
    },
  });
  expect(r.status(), 'venda').toBe(201);
  const venda = (await r.json()) as { id: string; numero: number; cliente: { id: string } };

  const ed = await api.put(`/clientes/${venda.cliente.id}`, { data: { nome: `Zap ${letras}`, celular: celularNovo } });
  expect(ed.status(), 'correção do celular').toBe(200);

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).first().click();
  await page.getByRole('button', { name: /Gerenciar vendas/ }).click();
  await page.getByLabel('Buscar venda').fill(letras);
  await page.locator(`[data-venda="${venda.numero}"]`).click();
  const modal = page.getByRole('dialog', { name: 'Detalhe da venda' });
  const zap = modal.getByRole('link', { name: 'Enviar no WhatsApp' });
  await expect(zap).toBeVisible();
  const href = (await zap.getAttribute('href')) ?? '';
  expect(href.startsWith(`https://wa.me/55${celularNovo}?text=`), 'celular atual').toBe(true);
  expect(href).not.toContain(celularErrado);
  // D-G12/C3-C4: o item agora é "cor · tamanho · qtd × preço" (sem o rótulo "Tamanho:").
  expect(decodeURIComponent(href)).toMatch(/ · \d+ × R\$ /);
  await expect(modal.getByRole('button', { name: 'Imprimir' })).toBeVisible();
  const estouro = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(estouro, 'sem rolagem horizontal').toBe(false);
  await page.screenshot({ path: `D:/apps/_scratch/vendas-capturas/VP-C2/detalhe-${tema}.png` });

  // Cancelada: sem WhatsApp.
  const c = await api.post(`/vendas/${venda.id}/cancelar`, { data: { motivo: 'Teste VP-C2' } });
  expect(c.ok(), 'cancelamento').toBe(true);
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).first().click();
  await page.getByRole('button', { name: /Gerenciar vendas/ }).click();
  await page.getByLabel('Buscar venda').fill(letras);
  await page.locator(`[data-venda="${venda.numero}"]`).click();
  const m2 = page.getByRole('dialog', { name: 'Detalhe da venda' });
  await expect(m2.getByText('Cancelada').first()).toBeVisible();
  await expect(m2.getByRole('link', { name: 'Enviar no WhatsApp' })).toHaveCount(0);
});
}
