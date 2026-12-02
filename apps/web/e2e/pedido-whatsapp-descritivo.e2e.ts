import { expect, test } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S32 · D6: a mensagem do pedido ao fornecedor descreve cada peça (produto, cor, tamanho, quantidade, valores e total).
// Evidência: o link do WhatsApp que a tela realmente abre, decodificado (o window.open é interceptado, nada sai do app).
test('enviar o pedido pelo WhatsApp abre um texto descritivo com produto, cor, tamanho, quantidade e total', async ({ page }) => {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const peca = await criarPeca(api, sufixo, 1);
  const cor = `Cor${sufixo.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string)}`;

  const whatsapp = `11977${sufixo.slice(0, 6)}`;
  const forn = await api.post('/fornecedores', { data: { nome: `Forn Zap ${sufixo}`, whatsapp, cnpj: null } });
  expect(forn.status(), 'fornecedor').toBe(201);
  const { id: fornecedor_id } = (await forn.json()) as { id: string };

  const ped = await api.post('/compras', { data: { fornecedor_id, itens: [{ sku_id: peca.skuId, quantidade: 3, custo_centavos: 4000 }] } });
  expect(ped.status(), 'pedido (rascunho)').toBe(201);
  const { numero } = (await ped.json()) as { numero: number };

  await page.addInitScript(() => {
    const abertas: string[] = [];
    (window as unknown as { __abertas: string[] }).__abertas = abertas;
    window.open = (url?: string | URL) => {
      abertas.push(String(url));
      return null;
    };
  });
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Compras' }).click();
  await page.getByRole('button', { name: /Pedidos/ }).click();
  await page.getByRole('button', { name: new RegExp(`Pedido ${numero} · `) }).click();
  await page.getByRole('button', { name: 'Enviar pelo WhatsApp' }).click();
  await expect(page.getByText('Pedido marcado como enviado')).toBeVisible();

  const abertas = await page.evaluate(() => (window as unknown as { __abertas: string[] }).__abertas);
  expect(abertas, 'abriu exatamente uma conversa').toHaveLength(1);
  const link = abertas[0] as string;
  expect(link.startsWith(`https://wa.me/55${whatsapp}?text=`), 'conversa do fornecedor').toBe(true);
  const texto = decodeURIComponent(link.split('?text=')[1] ?? '');
  expect(texto).toContain(`*Pedido de compra ${numero}*`);
  expect(texto).toContain(`*Peça E2E ${sufixo}*`);
  expect(texto).toContain(`${cor} · M · ${peca.codigo}`);
  expect(texto).toContain('3 × R$ 40,00');
  expect(texto).toContain('Subtotal: R$ 120,00');
  expect(texto).toContain('*Total: R$ 120,00*');
});
