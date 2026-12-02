import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// S28 · D1 (plano aprimoramentos-geral-2026-12-01): sem fornecedor, o card "Cadastre um fornecedor" do Novo pedido é
// um botão. Tocar abre o cadastro (o mesmo assistente); salvar volta ao Novo pedido com o fornecedor recém-criado JÁ
// escolhido; cancelar volta sem escolher nada. 360×640, 2 temas.
// O banco do E2E é compartilhado (outros specs criam fornecedores): para "não há fornecedor" a lista GET /fornecedores
// é respondida vazia pelo navegador enquanto `vazio` for verdadeiro (mesmo recurso de busca-servidor.e2e.ts). O cadastro
// (POST) e a leitura depois dele vão ao servidor de verdade.
const TEMAS = ['light', 'dark'] as const;
const PASTA = process.env.E2E_CAPTURAS;

async function abrirNovoPedidoSemFornecedor(page: Page, tema: (typeof TEMAS)[number], estado: { vazio: boolean }) {
  await page.route(/\/fornecedores(\?.*)?$/, async (rota) => {
    if (estado.vazio && rota.request().method() === 'GET') {
      await rota.fulfill({ json: { fornecedores: [], truncado: false, proximo: null } });
    } else {
      await rota.continue();
    }
  });
  await abrirInicio(page);
  await page.evaluate((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
  await expect(page.getByText('O que vamos fazer?')).toBeVisible();
  await page.getByRole('button', { name: 'Compras' }).click();
  await page.getByRole('button', { name: /Pedidos/ }).click();
  await page.getByRole('button', { name: 'Novo pedido' }).click();
}

async function conferirCard(page: Page, rotulo: string) {
  const card = page.getByRole('button', { name: 'Cadastrar fornecedor' });
  await expect(card, `${rotulo}: card é um botão`).toBeVisible();
  const m = await card.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { h: r.height, esq: r.left, dir: r.right, sw: e.scrollWidth, cw: e.clientWidth, larg: document.documentElement.clientWidth };
  });
  expect(m.h, `${rotulo}: alvo >= 44 px`).toBeGreaterThanOrEqual(44);
  expect(m.sw, `${rotulo}: scrollWidth ${m.sw} > clientWidth ${m.cw}`).toBeLessThanOrEqual(m.cw);
  expect(m.esq >= 0 && m.dir <= m.larg, `${rotulo}: dentro da tela`).toBe(true);
  expect(await card.locator('svg').count(), `${rotulo}: ícone e seta`).toBeGreaterThanOrEqual(2);
}

async function capturar(page: Page, nome: string) {
  if (!PASTA) return;
  mkdirSync(PASTA, { recursive: true });
  await page.screenshot({ path: `${PASTA}/${nome}.png` });
}

for (const tema of TEMAS) {
  test(`S28: salvar o fornecedor volta ao Novo pedido com ele escolhido (${tema})`, async ({ page }) => {
    test.setTimeout(90_000);
    await entrarComoDono(page);
    const estado = { vazio: true };
    const nome = `Forn S28 ${sufixoUnico()}`;
    await abrirNovoPedidoSemFornecedor(page, tema, estado);

    await expect(page.getByText('Cadastre um fornecedor')).toBeVisible();
    await conferirCard(page, `salvar ${tema}`);
    await capturar(page, `S28-card-${tema}`);

    await page.getByRole('button', { name: 'Cadastrar fornecedor' }).click();
    await expect(page.getByRole('heading', { name: 'Qual é o nome do fornecedor?', level: 2 })).toBeVisible();
    await page.getByLabel('Nome').fill(nome);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByLabel('WhatsApp com DDD').fill(`11977${sufixoUnico().slice(0, 6)}`);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('heading', { name: 'Confira e salve', level: 2 })).toBeVisible();

    estado.vazio = false; // daqui em diante a lista é a do servidor, que já terá o novo fornecedor
    const salvo = page.waitForResponse((x) => /\/fornecedores$/.test(x.url()) && x.request().method() === 'POST');
    await page.getByRole('button', { name: 'Salvar fornecedor' }).click();
    expect((await salvo).status(), 'POST /fornecedores').toBe(201);

    // Volta ao Novo pedido (passo 1) com o fornecedor recém-criado já marcado.
    await expect(page.getByRole('heading', { name: 'De quem vai comprar?', level: 2 })).toBeVisible();
    const marcado = page.getByRole('button', { name: nome });
    await expect(marcado).toHaveAttribute('aria-pressed', 'true');
    await expect(marcado).toHaveAttribute('data-destaque', 'true');
    await capturar(page, `S28-escolhido-${tema}`);

    // Já dá para continuar sem escolher de novo.
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('heading', { name: 'Quais peças?', level: 2 })).toBeVisible();
  });

  test(`S28: cancelar o cadastro volta ao Novo pedido sem escolher nada (${tema})`, async ({ page }) => {
    test.setTimeout(90_000);
    await entrarComoDono(page);
    const estado = { vazio: true };
    await abrirNovoPedidoSemFornecedor(page, tema, estado);

    await page.getByRole('button', { name: 'Cadastrar fornecedor' }).click();
    await expect(page.getByRole('heading', { name: 'Qual é o nome do fornecedor?', level: 2 })).toBeVisible();
    await page.getByLabel('Nome').fill('Desistência');
    await page.getByRole('button', { name: 'Cancelar' }).click();

    await expect(page.getByText('Cadastre um fornecedor')).toBeVisible();
    await conferirCard(page, `cancelar ${tema}`);
    await expect(page.getByRole('heading', { name: 'Qual é o nome do fornecedor?' })).toHaveCount(0);
    expect(new URL(page.url()).pathname, 'voltou ao Novo pedido').toBe('/compras/pedidos/novo');
  });
}
