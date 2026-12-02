import { expect, test, type Page } from '@playwright/test';
import { hojeEmSaoPaulo } from '../src/lib/datas';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// S05 · A5, D13: tocar no ÍCONE do calendário (ponta direita do campo) abre o mesmo seletor que tocar no corpo.
// Tela real com CampoData: Financeiro > Nova despesa > passo 3 "Vence em" (a tela de Compras é de outra sessão).
// 360×640, 2 temas, toque por coordenada do centro do ícone.
test.use({ hasTouch: true });

const TEMAS = ['light', 'dark'] as const;
const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Escolher o dia' });

function esperado(n: number): string {
  const [ano, mes] = hojeEmSaoPaulo().split('-');
  return `${String(n).padStart(2, '0')}/${mes}/${ano}`;
}

test('tocar no icone do calendario abre o seletor e gravar o dia; o corpo do campo continua abrindo', async ({ page }) => {
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const cat = await api.post('/categorias', { data: { nome: `Ico ${s}`, atributos: [], tipo: 'financeira' } });
  expect(cat.status(), 'categoria financeira').toBe(201);

  for (const tema of TEMAS) {
    await page.goto('/');
    await page.evaluate((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', tema);
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Financeiro' }).click();
    await page.getByRole('button', { name: /Nova despesa/ }).click();
    await page.getByRole('button', { name: `Ico ${s}` }).click();
    await page.locator('[data-botao="principal"]').click();
    await page.getByLabel('Valor').fill('10,00');
    await page.getByLabel('O que é?').fill(`Ico ${s} ${tema}`);
    await page.locator('[data-botao="principal"]').click();

    const campo = page.getByRole('textbox', { name: /Vence em/ });
    await expect(campo).toBeVisible();

    // O ícone é um botão rotulado, com alvo >= 44 px, e é ele que recebe o toque no seu centro.
    const botao = page.getByRole('button', { name: 'Abrir calendário' });
    await expect(botao, `${tema}: botão rotulado`).toHaveCount(1);
    const caixa = (await botao.boundingBox())!;
    expect(caixa.width, `${tema}: largura do alvo`).toBeGreaterThanOrEqual(44);
    expect(caixa.height, `${tema}: altura do alvo`).toBeGreaterThanOrEqual(44);
    const cx = caixa.x + caixa.width / 2;
    const cy = caixa.y + caixa.height / 2;
    const alvoNoCentro = await page.evaluate(([x, y]) => {
      const e = document.elementFromPoint(x as number, y as number);
      return !!e?.closest('button[aria-label="Abrir calendário"]');
    }, [cx, cy]);
    expect(alvoNoCentro, `${tema}: o centro do ícone é o botão, não o input`).toBe(true);
    const campoBox = (await campo.boundingBox())!;
    expect(caixa.x + caixa.width, `${tema}: ícone dentro do campo`).toBeLessThanOrEqual(campoBox.x + campoBox.width);

    // Toque por coordenada no centro do ícone abre o seletor; escolher o dia grava.
    await page.touchscreen.tap(cx, cy);
    await expect(dialogo(page), `${tema}: ícone abre o calendário`).toBeVisible();
    await page.waitForTimeout(400);
    await dialogo(page)
      .locator('.mantine-DatePicker-day:not([data-outside]):not([data-disabled])')
      .getByText('27', { exact: true })
      .tap();
    await expect(dialogo(page)).toBeHidden();
    await expect(campo, `${tema}: dia gravado pelo ícone`).toHaveValue(esperado(27));

    // O corpo do campo continua abrindo.
    await campo.tap();
    await expect(dialogo(page), `${tema}: corpo abre o calendário`).toBeVisible();
    await page.waitForTimeout(400);
    await dialogo(page)
      .locator('.mantine-DatePicker-day:not([data-outside]):not([data-disabled])')
      .getByText('26', { exact: true })
      .tap();
    await expect(campo).toHaveValue(esperado(26));

    await page.screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/S05/campo-data-icone-${tema}.png` });
  }
});
