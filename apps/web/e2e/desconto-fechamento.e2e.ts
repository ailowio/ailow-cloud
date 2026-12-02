import { expect, test, type Page } from '@playwright/test';

// VF-B2 / D-V7: desconto em 1 linha (Nenhum | % | R$) com ícones, nos 2 temas, a 360 px.
// O cálculo vem de `packages/shared` (inalterado): peça de R$ 99,00; 10% => R$ 89,10; R$ 10,00 => R$ 89,00.
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

const TEMAS = ['dark', 'light'] as const;

async function irAoFechamento(page: Page, tema: (typeof TEMAS)[number]) {
  const api = await entrarComoDono(page);
  const sufixo = sufixoUnico();
  const celular = `119${sufixo}`;
  const cliente = await api.post('/clientes', { data: { nome: `E2E ${sufixo}`, celular, aviso_lgpd: false } });
  expect(cliente.status()).toBe(201);
  const peca = await criarPeca(api, sufixo, 5);
  await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Vendas' }).click();
  await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/C1: a Nova venda abre em Catálogo
  await page.getByLabel('Buscar').fill(peca.codigo);
  await page.locator('[data-toque="peca"]', { hasText: peca.codigo }).click();
  await page.getByRole('button', { name: 'Finalizar', exact: true }).click();
  await page.getByLabel('Celular do cliente').fill(celular);
  await expect(page.getByText(`E2E ${sufixo}`)).toBeVisible();
}

for (const tema of TEMAS) {
  test(`Desconto (tema ${tema}): 3 botões na mesma linha, alvo >= 44 px, sem rolagem horizontal`, async ({ page }) => {
    await irAoFechamento(page, tema);
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
    const grupo = page.locator('[data-desconto-modos]');
    await expect(grupo).toBeVisible();
    const botoes = grupo.getByRole('button');
    await expect(botoes).toHaveCount(3);
    await expect(botoes.nth(0)).toHaveAttribute('aria-pressed', 'true');
    await expect(botoes.nth(1)).toHaveAttribute('aria-pressed', 'false');
    const m = await page.evaluate(() => {
      const g = document.querySelector('[data-desconto-modos]') as HTMLElement;
      const caixas = [...g.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
      const raiz = document.documentElement;
      return {
        tops: caixas.map((c) => c.top),
        alturas: caixas.map((c) => c.height),
        larguras: caixas.map((c) => c.width),
        direita: Math.max(...caixas.map((c) => c.right)),
        esquerda: Math.min(...caixas.map((c) => c.left)),
        larguraJanela: window.innerWidth,
        transbordo: raiz.scrollWidth - raiz.clientWidth,
        transbordoGrupo: g.scrollWidth - g.clientWidth,
        // O rótulo do Mantine recorta com reticências/overflow: o corte aparece no <span> do rótulo, não no botão.
        textoCortado: [...g.querySelectorAll('button')].some(
          (b) => b.scrollWidth > b.clientWidth || [...b.querySelectorAll('span')].some((s) => s.scrollWidth > s.clientWidth),
        ),
      };
    });
    expect(Math.max(...m.tops) - Math.min(...m.tops), `${tema}: tops dos 3 botões`).toBeLessThanOrEqual(2);
    expect(Math.min(...m.alturas), `${tema}: altura do alvo`).toBeGreaterThanOrEqual(44);
    expect(Math.min(...m.larguras), `${tema}: largura do alvo`).toBeGreaterThanOrEqual(44);
    expect(m.esquerda).toBeGreaterThanOrEqual(0);
    expect(m.direita).toBeLessThanOrEqual(m.larguraJanela);
    expect(m.transbordo, `${tema}: rolagem horizontal`).toBeLessThanOrEqual(0);
    expect(m.transbordoGrupo).toBeLessThanOrEqual(0);
    expect(m.textoCortado, `${tema}: rótulo cortado`).toBe(false);
    // D-V7: o nome acessível é completo; o texto visível continua curto.
    for (const nome of ['Sem desconto', 'Desconto percentual', 'Desconto em reais']) {
      await expect(grupo.getByRole('button', { name: nome })).toBeVisible();
      // D-G12/C2: nenhuma opção repete o próprio texto com ícone (antes: 1 svg por botão).
      await expect(grupo.getByRole('button', { name: nome }).locator('svg')).toHaveCount(0);
    }
    await grupo.screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/S11/desconto-${tema}-grupo.png` });
    await page.screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/S11/desconto-${tema}.png` });
  });
}

test('Desconto percentual de 10% fecha a venda com R$ 89,10', async ({ page }) => {
  await irAoFechamento(page, 'light');
  await page.locator('[data-desconto-modos]').getByRole('button', { name: 'Desconto percentual' }).click();
  await expect(page.locator('[data-desconto-modos]').getByRole('button', { name: 'Desconto percentual' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('textbox', { name: 'Percentual' }).fill('10');
  // C2: o campo traz o sufixo coerente com a opção.
  await expect(page.locator('[data-desconto-sufixo]')).toHaveText('%');
  await expect(page.getByText(/^Total/)).toContainText('89,10');
  await page.getByRole('button', { name: 'Pix' }).click();
  await page.getByRole('button', { name: 'Finalizar' }).click();
  await expect(page.getByText(/^Venda \d+/).first()).toBeVisible();
  await expect(page.getByText('89,10').first()).toBeVisible();
});

test('Desconto em reais de R$ 10,00 fecha a venda com R$ 89,00', async ({ page }) => {
  await irAoFechamento(page, 'dark');
  await page.locator('[data-desconto-modos]').getByRole('button', { name: 'Desconto em reais' }).click();
  await page.getByRole('textbox', { name: 'Desconto em reais' }).fill('10,00');
  await expect(page.locator('[data-desconto-sufixo]')).toHaveText('R$');
  await expect(page.getByText(/^Total/)).toContainText('89,00');
  await page.screenshot({ path: 'D:/apps/_scratch/aprimoramento-geral/shots/S11/desconto-reais-dark.png' });
  await page.getByRole('button', { name: 'Pix' }).click();
  await page.getByRole('button', { name: 'Finalizar' }).click();
  await expect(page.getByText(/^Venda \d+/).first()).toBeVisible();
  await expect(page.getByText('89,00').first()).toBeVisible();
});
