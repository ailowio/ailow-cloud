import { expect, test } from '@playwright/test';
import { criarPeca, entrarComoDono, saldo, sufixoUnico } from './apoio';

// D-V6 (VF-B1): o campo "Celular do cliente" mostra (11) 91234-5678 ao digitar; a venda sai com os 11 dígitos
// e achando o cliente certo (a prova vem da API, L-0017). Digitação tecla a tecla (cursor não pode pular).
test('Fechamento: celular digitado fica mascarado, o cursor não pula e a venda fecha com o cliente certo', async ({ page }) => {
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const letras = s.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);
  const celular = `119${s}`;
  const cliente = await api.post('/clientes', { data: { nome: `Mascara ${letras}`, celular, aviso_lgpd: false } });
  expect(cliente.status()).toBe(201);
  const peca = await criarPeca(api, s, 3);

  await page.goto('/');
  await expect(page.getByText('O que vamos fazer?')).toBeVisible();
  await page.getByRole('button', { name: 'Vendas' }).click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/C1: a Nova venda abre em Catálogo
  await page.getByLabel('Buscar').fill(peca.codigo);
  await page.locator('[data-toque="peca"]', { hasText: peca.codigo }).click();
  await page.getByRole('button', { name: 'Finalizar', exact: true }).click();

  const campo = page.getByLabel('Celular do cliente');
  await campo.pressSequentially(celular, { delay: 20 });
  const esperado = `(${celular.slice(0, 2)}) ${celular.slice(2, 7)}-${celular.slice(7)}`;
  await expect(campo).toHaveValue(esperado);
  await expect(page.getByText(`Mascara ${letras}`)).toBeVisible();

  // Apagar no meio: o cursor fica no lugar e dá para seguir digitando ali.
  await campo.press('Home');
  for (let i = 0; i < 9; i++) await campo.press('ArrowRight');
  await campo.press('Backspace');
  await campo.pressSequentially(celular[5] as string, { delay: 20 });
  await expect(campo).toHaveValue(esperado);

  await page.getByRole('button', { name: 'Pix' }).click();
  await page.getByRole('button', { name: 'Finalizar' }).click();
  await expect(page).toHaveURL(/\/vendas\/comprovante$/);
  expect(await saldo(api, peca.skuId)).toBe(2);

  const r = await api.get(`/clientes?q=${celular}`);
  const { clientes } = (await r.json()) as { clientes: { id: string; celular: string; nome: string }[] };
  const achado = clientes.find((c) => c.celular === celular);
  expect(achado?.nome).toBe(`Mascara ${letras}`);
  // A venda ficou no histórico do cliente certo (e só nele): 1 compra, concluída.
  const h = await api.get(`/vendas/por-cliente/${achado?.id as string}`);
  expect(h.ok(), 'histórico do cliente').toBe(true);
  const hist = (await h.json()) as { compras: { status: string }[] };
  expect(hist.compras).toHaveLength(1);
  expect(hist.compras[0]?.status).not.toBe('cancelada');
});
