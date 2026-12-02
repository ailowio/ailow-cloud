import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// VP-C3 / D-V10: Imprimir abre a escolha A4 | Térmica 80 mm; o papel leva só a folha do comprovante.
// Sem extrair texto do PDF (sem dependência nova): o conteúdo vem do DOM em mídia `print` e o formato/tamanho
// vem do PDF gerado pelo Chromium com o @page do CSS (preferCSSPageSize).
const PASTA = 'D:/apps/_scratch/vendas-capturas/VP-C3';

function paginasETamanho(pdf: Buffer): { paginas: number; largura: number; altura: number } {
  const txt = pdf.toString('latin1');
  const paginas = (txt.match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
  const m = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(txt);
  expect(m, 'MediaBox no PDF').toBeTruthy();
  return { paginas, largura: Number(m?.[1]), altura: Number(m?.[2]) };
}

async function imprimir(page: Page, escopo: ReturnType<Page['locator']>, formato: 'a4' | 'termica', nome: string, peca: string) {
  await escopo.getByRole('button', { name: 'Imprimir' }).click();
  const escolha = page.getByRole('dialog', { name: 'Imprimir comprovante' });
  await expect(escolha.getByRole('button', { name: 'A4 (folha inteira)' })).toBeVisible();
  await expect(escolha.getByRole('button', { name: 'Térmica 80 mm' })).toBeVisible();
  await escolha.locator(`[data-formato="${formato}"]`).click();
  await expect(page.locator('html')).toHaveAttribute('data-impressao', formato);

  await page.emulateMedia({ media: 'print' });
  // Nada além da folha: botões, moldura e Modal somem; a folha mostra o conteúdo.
  for (const rotulo of ['Imprimir', 'Cancelar venda', 'Nova venda', 'Enviar no WhatsApp']) {
    await expect(page.getByText(rotulo, { exact: true }).filter({ visible: true }), `"${rotulo}" fora do papel`).toHaveCount(0);
  }
  const visiveis = await page.evaluate(() =>
    [...document.body.children].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.className || e.tagName),
  );
  expect(visiveis.length, `só a folha no papel: ${visiveis.join(',')}`).toBe(1);
  const folha = page.locator('[data-folha-impressao]');
  await expect(folha).toBeVisible();
  const texto = await folha.innerText();
  expect(texto).toContain('Comprovante de venda');
  expect(texto).toContain(peca);
  expect(texto).toContain('Tamanho: M');
  expect(texto).toContain('Cor:');
  expect(texto).toContain('Total');
  expect(texto).toContain('R$');
  expect(texto).toContain('Pix');
  expect(texto).toMatch(/\d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/);

  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: false });
  mkdirSync(PASTA, { recursive: true });
  writeFileSync(`${PASTA}/${nome}-${formato}.pdf`, pdf);
  const t = paginasETamanho(pdf);
  console.log(`${nome}-${formato}: ${JSON.stringify(t)}`);
  if (formato === 'a4') {
    expect(t.paginas, 'A4 em 1 página').toBe(1);
    expect(Math.abs(t.largura - 595)).toBeLessThan(3);
    expect(Math.abs(t.altura - 842)).toBeLessThan(3);
  } else {
    expect(Math.abs(t.largura - 227), `largura térmica ${t.largura}`).toBeLessThan(3);
    expect(t.paginas, 'térmica em 1 página').toBe(1);
  }

  // Fim da impressão: o navegador dispara afterprint e tudo volta ao normal.
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('html')).not.toHaveAttribute('data-impressao', /.+/);
  await expect(page.locator('[data-folha-impressao]')).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Imprimir comprovante' })).toHaveCount(0);
}

async function capturarEscolha(page: Page, escopo: ReturnType<Page['locator']>, tema: 'dark' | 'light') {
  await escopo.getByRole('button', { name: 'Imprimir' }).click();
  const escolha = page.getByRole('dialog', { name: 'Imprimir comprovante' });
  await expect(escolha).toBeVisible();
  const estouro = await page.evaluate(() => {
    const m = document.querySelector('[role="dialog"]') as HTMLElement;
    return [...m.querySelectorAll('button')].some((b) => b.scrollWidth > b.clientWidth) || document.documentElement.scrollWidth > document.documentElement.clientWidth;
  });
  expect(estouro, `sem estouro (${tema})`).toBe(false);
  const caixa = await escolha.locator('[data-formato="termica"]').boundingBox();
  expect((caixa?.y ?? 0) + (caixa?.height ?? 0), 'botão dentro da tela').toBeLessThanOrEqual(640);
  mkdirSync(PASTA, { recursive: true });
  await page.screenshot({ path: `${PASTA}/escolha-formato-${tema}.png` });
  await escolha.getByRole('button', { name: 'Fechar' }).click();
  await expect(escolha).toHaveCount(0);
}

test('imprimir: escolha A4 | térmica e papel só com a folha (comprovante e detalhe)', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    window.print = () => {};
    if (!localStorage.getItem('mantine-color-scheme-value')) localStorage.setItem('mantine-color-scheme-value', 'dark');
  });
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const peca = await criarPeca(api, sufixo, 5);
  const nomePeca = `Peça E2E ${sufixo}`;
  const celular = `119${sufixo}`;
  expect((await api.post('/clientes', { data: { nome: `E2E ${sufixo}`, celular, aviso_lgpd: false } })).status()).toBe(201);

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/C1: a Nova venda abre em Catálogo
  await page.getByLabel('Buscar').fill(peca.codigo);
  await page.locator('[data-toque="peca"]', { hasText: peca.codigo }).click();
  await page.getByRole('button', { name: 'Finalizar', exact: true }).click();
  await page.getByLabel('Celular do cliente').fill(celular);
  await expect(page.getByText(`E2E ${sufixo}`)).toBeVisible();
  await page.getByRole('button', { name: 'Pix' }).click();
  await page.getByRole('button', { name: 'Finalizar' }).click();
  await expect(page.getByText(/^Venda \d+/).first()).toBeVisible();
  const numero = Number((await page.getByText(/^Venda \d+/).first().innerText()).replace(/\D/g, ''));

  // Tela de escolha, 360x640: tema escuro aqui, claro no detalhe (recarregar perde o comprovante).
  await capturarEscolha(page, page.locator('body'), 'dark');

  // A partir do Comprovante.
  await imprimir(page, page.locator('body'), 'a4', 'comprovante', nomePeca);
  await imprimir(page, page.locator('body'), 'termica', 'comprovante', nomePeca);

  // A partir do detalhe (dentro de um Modal).
  await page.evaluate(() => localStorage.setItem('mantine-color-scheme-value', 'light'));
  await page.goto('/');
  await expect(page.getByText('O que vamos fazer?')).toBeVisible();
  await page.getByRole('button', { name: 'Vendas' }).first().click();
  await page.getByRole('button', { name: /Gerenciar vendas/ }).click();
  await page.getByLabel('Buscar venda').fill(sufixo);
  await page.locator(`[data-venda="${numero}"]`).click();
  const detalhe = page.getByRole('dialog', { name: 'Detalhe da venda' });
  await capturarEscolha(page, detalhe, 'light');
  await imprimir(page, detalhe, 'a4', 'detalhe', nomePeca);
  await imprimir(page, detalhe, 'termica', 'detalhe', nomePeca);
});
