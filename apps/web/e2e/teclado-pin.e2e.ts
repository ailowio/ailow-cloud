import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { entrarComoDono, PIN_DE_TESTE } from './apoio';

// VN-A1 / D-V1: teclado do PIN com as medidas do Ailow Pulse (TecladoPin.tsx do Pulse: teclas 64 px, spacing 10,
// dígito 26 px, linha de situação mih 44, stroke 1.75). Medido no DOM em 360×640 nos 2 temas (L-0015/L-0017).
const PASTA_CAPTURAS = 'D:/apps/_scratch/vendas-capturas/VN-A1';
let aparelho: { name: string; value: string; domain: string; path: string }[] = [];
let nomeDono = '';

test.beforeAll(async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL });
  const page = await ctx.newPage();
  const api = await entrarComoDono(page);
  nomeDono = ((await (await api.get('/acesso/eu')).json()) as { usuario: { nome: string } }).usuario.nome;
  await api.post('/acesso/sair');
  aparelho = (await ctx.cookies()).filter((c) => c.name === 'aparelho');
  expect(aparelho.length, 'cookie do aparelho vinculado').toBe(1);
  await ctx.close();
  mkdirSync(PASTA_CAPTURAS, { recursive: true });
});

async function abrirPin(page: Page, tema: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await page.context().addCookies(aparelho);
  await page.goto('/');
  await expect(page.getByText('Quem está usando?')).toBeVisible();
  await page.getByRole('button', { name: new RegExp(nomeDono) }).click();
  await expect(page.getByRole('button', { name: '5', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
}

for (const tema of ['light', 'dark'] as const) {
  test(`D-V1 (${tema}): teclas 64 px, espaçamento 10, dígito 26, ícone 1.75, linha de situação 44, sem rolagem`, async ({ page }) => {
    await abrirPin(page, tema);
    const botao = (n: string) => page.getByRole('button', { name: n, exact: true });
    const [b1, b2, b3, b4, b7, b0, ap] = await Promise.all(
      ['1', '2', '3', '4', '7', '0'].map((n) => botao(n).boundingBox()).concat(page.getByRole('button', { name: 'Apagar' }).boundingBox()),
    );
    for (const b of [b1, b2, b3, b4, b7, b0, ap]) expect(b).not.toBeNull();
    const [k1, k2, k3, k4, k7, k0, kA] = [b1!, b2!, b3!, b4!, b7!, b0!, ap!];

    for (const [nome, k] of [['1', k1], ['2', k2], ['3', k3], ['0', k0], ['Apagar', kA]] as const) {
      expect(Math.abs(k.height - 64), `altura da tecla ${nome}`).toBeLessThanOrEqual(1);
      expect(k.width, `largura da tecla ${nome} (grade de 320 px, 3 colunas, 10 px)`).toBeGreaterThanOrEqual(64);
    }
    // Largura: a grade tem maw 320 e spacing 10 → (320 − 20) / 3 = 100 px, igual ao Pulse (o 360 px comporta os 320).
    expect(Math.abs(k1.width - 100)).toBeLessThanOrEqual(1);
    // Espaçamento horizontal e vertical = 10 px (±1).
    expect(Math.abs(k2.x - (k1.x + k1.width) - 10), 'espaço horizontal 1→2').toBeLessThanOrEqual(1);
    expect(Math.abs(k3.x - (k2.x + k2.width) - 10), 'espaço horizontal 2→3').toBeLessThanOrEqual(1);
    expect(Math.abs(k4.y - (k1.y + k1.height) - 10), 'espaço vertical 1→4').toBeLessThanOrEqual(1);
    expect(Math.abs(k7.y - (k4.y + k4.height) - 10), 'espaço vertical 4→7').toBeLessThanOrEqual(1);

    const fonte = await botao('5').evaluate((e) => getComputedStyle(e).fontSize);
    expect(fonte).toBe('26px');
    const traco = await page.getByRole('button', { name: 'Apagar' }).locator('svg').getAttribute('stroke-width');
    expect(traco).toBe('1.75');

    // Linha de situação reservada: 44 px de altura mesmo vazia, entre os pontos e o teclado.
    const status = page.locator('main [role="status"]').first();
    const st = await status.boundingBox();
    expect(st!.height).toBeGreaterThanOrEqual(44);
    expect(st!.y + st!.height, 'a linha de situação termina antes do teclado').toBeLessThanOrEqual(k1.y + 1);

    // "Apagar" desabilitado sem dígito; habilitado com 1.
    await expect(page.getByRole('button', { name: 'Apagar' })).toBeDisabled();
    await botao('1').click();
    await expect(page.getByRole('button', { name: 'Apagar' })).toBeEnabled();
    await page.getByRole('button', { name: 'Apagar' }).click();
    await expect(page.getByRole('button', { name: 'Apagar' })).toBeDisabled();

    // Sem rolagem horizontal; fim do teclado dentro da janela 360×640 (sem rodapé fixo nesta tela).
    const m = await page.evaluate(() => {
      const e = document.documentElement;
      return { sw: e.scrollWidth, cw: e.clientWidth, sh: e.scrollHeight, ih: window.innerHeight };
    });
    expect(m.sw, 'overflow horizontal').toBeLessThanOrEqual(m.cw);
    expect(k0.y + k0.height, 'fim do teclado na janela').toBeLessThanOrEqual(m.ih);
    console.log(`MEDIDAS ${tema}: tecla ${k1.width}x${k1.height}; gap-h ${k2.x - (k1.x + k1.width)}/${k3.x - (k2.x + k2.width)}; gap-v ${k4.y - (k1.y + k1.height)}/${k7.y - (k4.y + k4.height)}; fonte ${fonte}; stroke ${traco}; linha ${st!.height}; fim teclado ${k0.y + k0.height} de ${m.ih}; scrollH ${m.sh}`);
    await page.screenshot({ path: `${PASTA_CAPTURAS}/pin-${tema}.png` });
  });
}

test('D-V1: teclado físico digita o PIN (dígitos, Backspace) e entra', async ({ page }) => {
  await abrirPin(page, 'light');
  await page.keyboard.press('1');
  await page.keyboard.press('2');
  await expect(page.locator('[aria-label="2 de 4 dígitos"]')).toBeVisible();
  await page.keyboard.press('Backspace');
  await expect(page.locator('[aria-label="1 de 4 dígitos"]')).toBeVisible();
  await page.keyboard.press('Backspace');
  await expect(page.locator('[aria-label="0 de 4 dígitos"]')).toBeVisible();
  await page.keyboard.type(PIN_DE_TESTE);
  await expect(page.getByText('O que vamos fazer?')).toBeVisible();
});
