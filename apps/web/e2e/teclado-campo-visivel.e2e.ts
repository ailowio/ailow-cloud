import { expect, test, type Locator, type Page } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S01 · A1 (plano aprimoramentos-geral-2026-12-01): ao tocar num campo, ele tem de ficar inteiro na área visível,
// mesmo depois de o teclado terminar de abrir (o Chrome só rola uma vez, no foco, ANTES de o teclado ocupar a tela).
// TÉCNICA E LIMITE: o Playwright não tem teclado virtual. Simulamos o resultado dele: a janela nasce 360×640, o campo
// é tocado (foco com tudo visível) e SÓ DEPOIS a janela encolhe para 360×340 (page.setViewportSize), que dispara
// `resize` na janela e em `visualViewport`, como o Chrome Android com `interactive-widget=resizes-content`.
// Isso NÃO prova o comportamento do Gboard/WebView real (animação, barra de sugestões, iOS): Pedro valida no celular.
const ALTURA_COM_TECLADO = 340;
test.use({ hasTouch: true });

async function dentroDaAreaVisivel(page: Page, campo: Locator) {
  return campo.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const vv = window.visualViewport;
    const topo = vv ? vv.offsetTop : 0;
    const fim = topo + (vv ? vv.height : window.innerHeight);
    const area = (document.getElementById('conteudo') as HTMLElement).getBoundingClientRect();
    return {
      campo: { topo: Math.round(r.top), fim: Math.round(r.bottom) },
      visual: { topo: Math.round(topo), fim: Math.round(fim) },
      conteudo: { topo: Math.round(area.top), fim: Math.round(area.bottom) },
      dentro: r.top >= Math.max(topo, area.top) && r.bottom <= Math.min(fim, area.bottom),
    };
  });
}

async function tocarEAbrirTeclado(page: Page, campo: Locator, rotulo: string) {
  await page.setViewportSize({ width: 360, height: 640 });
  await campo.scrollIntoViewIfNeeded();
  // Empurra o campo para o pé da área rolável (onde o teclado o esconderia), se a rolagem permitir.
  await campo.evaluate((el) => {
    const area = document.getElementById('conteudo') as HTMLElement;
    area.scrollTop += el.getBoundingClientRect().bottom - (area.getBoundingClientRect().bottom - 16);
  });
  await campo.click();
  await expect(campo).toBeFocused();
  const antes = await dentroDaAreaVisivel(page, campo);
  // O "teclado" sobe até esconder o campo inteiro: no máximo 340 px de altura útil, ou menos quando o formulário é
  // curto e o campo não alcança o pé da tela (layout do CI). Assim o teste não depende de quanto a página rola.
  const alturaComTeclado = Math.max(200, Math.min(ALTURA_COM_TECLADO, antes.campo.topo));
  expect(antes.campo.fim, `${rotulo}: com a tela cheia o campo fica abaixo da altura que sobra com o teclado ${JSON.stringify(antes)}`).toBeGreaterThan(alturaComTeclado);
  await page.setViewportSize({ width: 360, height: alturaComTeclado });
  // O ajuste pode esperar o teclado "terminar de abrir": dá até 2 s e confere o estado final.
  await expect
    .poll(async () => (await dentroDaAreaVisivel(page, campo)).dentro, {
      timeout: 2000,
      message: `${rotulo}: campo inteiro na área visível depois do teclado abrir`,
    })
    .toBe(true);
  expect((await dentroDaAreaVisivel(page, campo)).visual.fim, `${rotulo}: a janela encolheu`).toBeLessThanOrEqual(alturaComTeclado);
}

test('Fechamento da venda: o campo tocado fica visível depois do teclado abrir (2 campos, "nem sempre")', async ({ page }) => {
  const api = await entrarComoDono(page);
  const peca = await criarPeca(api, sufixoUnico(), 5);

  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/C1: a Nova venda abre no Catálogo
  await page.getByLabel('Buscar').fill(peca.codigo);
  await page.locator('[data-toque="peca"]', { hasText: peca.codigo }).click();
  await page.getByRole('button', { name: 'Finalizar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Fechar venda' })).toBeVisible();

  // Várias formas de pagamento alongam o formulário: o último campo fica no pé da tela.
  const adicionar = page.getByRole('button', { name: 'Adicionar outra forma' });
  await adicionar.click();
  for (let i = 0; i < 3 && (await adicionar.count()) > 0; i++) await adicionar.click();
  const valores = page.getByRole('textbox', { name: /^Valor da forma \d+$/ });
  const n = await valores.count();
  expect(n, 'formulário com várias formas').toBeGreaterThanOrEqual(3);

  await tocarEAbrirTeclado(page, valores.nth(n - 1), 'último valor');
  // 2ª rodada (prova o "nem sempre"): o teclado "fecha" (janela volta a 640), o campo continua focado e é tocado de
  // novo — esse toque não dispara foco, que era a causa do campo escondido. Não depende do layout (no CI o penúltimo
  // campo não alcançava o pé da tela).
  await tocarEAbrirTeclado(page, valores.nth(n - 1), 'novo toque no mesmo campo já focado');
});
