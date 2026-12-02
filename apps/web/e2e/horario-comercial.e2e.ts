import { expect, test, type Page } from '@playwright/test';
import { abrirInicio, entrarComoDono } from './apoio';

// S26 / F1 / D-G7 (ADR 022): Configurações › Horário comercial. O Dono muda o sábado para 09:00–13:00, salva,
// recarrega e vê; domingo nasce fechado. 360×640 nos 2 temas (L-0015): sem rolagem lateral, alvos ≥ 44 px, screenshot.

const PADRAO = {
  dias: [{ fechado: true }, ...Array.from({ length: 6 }, () => ({ abre: '09:00', fecha: '17:00' }))],
};

async function abrirHorario(page: Page) {
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Configurações' }).click();
  await page.getByRole('button', { name: /^Horário comercial/ }).click();
  await expect(page.getByText('Sábado', { exact: true })).toBeVisible();
}

for (const tema of ['dark', 'light'] as const) {
  test(`horário comercial: Dono muda o sábado para 09:00–13:00, salva, recarrega e vê (${tema})`, async ({ page }) => {
    test.setTimeout(120_000);
    const api = await entrarComoDono(page);
    expect((await api.put('/empresa/horario-comercial', { data: PADRAO })).status()).toBe(200);
    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    try {
      await abrirHorario(page);

      // Padrão: domingo fechado (sem campos de hora), segunda a sábado abertos 09:00–17:00.
      const domingo = page.locator('[data-dia="0"]');
      await expect(domingo.getByRole('switch')).not.toBeChecked();
      await expect(domingo.getByLabel('Abre')).toHaveCount(0);
      await expect(page.getByLabel('Sábado: abre')).toHaveValue('09:00');
      await expect(page.getByLabel('Sábado: fecha')).toHaveValue('17:00');

      // Muda o sábado para fechar às 13:00 e salva.
      await page.getByLabel('Sábado: fecha').click();
      await page.getByRole('option', { name: '13:00', exact: true }).click();
      await expect(page.getByLabel('Sábado: fecha')).toHaveValue('13:00');
      await page.getByRole('button', { name: 'Salvar horário' }).click();
      await expect(page.getByText('Horário salvo')).toBeVisible();

      // O servidor guardou; recarregar a tela mostra o mesmo.
      const guardado = (await (await api.get('/empresa/horario-comercial')).json()) as typeof PADRAO;
      expect(guardado.dias[6]).toEqual({ abre: '09:00', fecha: '13:00' });
      expect(guardado.dias[0]).toEqual({ fechado: true });
      await page.reload();
      await expect(page.getByText('Sábado', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Sábado: abre')).toHaveValue('09:00');
      await expect(page.getByLabel('Sábado: fecha')).toHaveValue('13:00');

      // Abrir o domingo mostra o padrão 09:00–17:00 para ajustar.
      await page.getByRole('switch', { name: 'Domingo: aberto' }).setChecked(true, { timeout: 10_000 });
      await expect(page.getByLabel('Domingo: abre')).toHaveValue('09:00');

      // Medidas (L-0015): nada estoura a largura nem passa do contêiner; alvos de toque ≥ 44 px.
      const m = await page.evaluate(() => {
        const alvos = [...document.querySelectorAll<HTMLElement>('[data-horario-comercial] input, [data-horario-comercial] button')];
        const botaoSalvar = [...document.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent?.includes('Salvar horário'));
        return {
          lateral: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          baixos: alvos
            .filter((e) => e.getAttribute('type') !== 'hidden' && e.getBoundingClientRect().width > 0)
            // O input do Switch é escondido: o alvo de toque é o conjunto trilho + rótulo (raiz do Switch).
            .map((e) => ({
              h: (e.getAttribute('role') === 'switch' ? (e.closest('[class*="Switch-root"]') ?? e) : e).getBoundingClientRect().height,
              t: e.getAttribute('aria-label') ?? e.textContent,
            }))
            .filter((x) => x.h < 44),
          salvarH: botaoSalvar?.getBoundingClientRect().height ?? 0,
          direitaMax: Math.max(...[...document.querySelectorAll<HTMLElement>('[data-dia]')].map((e) => e.getBoundingClientRect().right)),
          largura: document.documentElement.clientWidth,
        };
      });
      expect(m.lateral, 'sem rolagem lateral').toBe(false);
      expect(m.baixos, 'alvos abaixo de 44 px').toEqual([]);
      expect(m.salvarH).toBeGreaterThanOrEqual(44);
      expect(m.direitaMax, 'cartões dentro da tela').toBeLessThanOrEqual(m.largura);
      await page.screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/S26/horario-${tema}.png`, fullPage: true });
    } finally {
      await api.put('/empresa/horario-comercial', { data: PADRAO });
    }
  });
}
