import { expect, test } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// S06 (G1, G4, D-G12): a ficha do cliente mostra "Editar" (com ícone, no lugar de "Corrigir nome ou celular") e
// "Cliente desde dd/mm/aaaa" com a data de cadastro do cliente criado no próprio teste (L-0025). A evidência vem do
// DOM do navegador (L-0017) e a medida a 360×640 nos 2 temas (L-0015).
const TEMAS = ['dark', 'light'] as const;
const PASTA_SHOTS = 'D:/apps/_scratch/aprimoramento-geral/shots/S06';

// Dia de hoje no relógio de São Paulo (o mesmo do servidor, ADR 005), em dd/mm/aaaa.
function hojeBr(): string {
  const [ano, mes, dia] = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(new Date())
    .split('-');
  return `${dia}/${mes}/${ano}`;
}

for (const tema of TEMAS) {
  test(`Ficha do cliente (tema ${tema}): botão Editar com ícone e "Cliente desde" com a data de cadastro, sem estourar a 360 px`, async ({ page }) => {
    const api = await entrarComoDono(page);
    const sufixo = sufixoUnico();
    const letras = sufixo.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);
    const nome = `Ficha ${letras}`;
    const criado = await api.post('/clientes', { data: { nome, celular: `219${sufixo.slice(-8)}` } });
    expect(criado.status()).toBe(201);

    await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Clientes' }).first().click();
    await page.getByLabel('Buscar cliente', { exact: true }).fill(nome);
    await page.locator('.ailow-bloco', { hasText: nome }).click();

    const editar = page.getByRole('button', { name: 'Editar', exact: true });
    await expect(editar).toBeVisible();
    await expect(editar.locator('svg')).toHaveCount(1); // o ícone
    await expect(page.getByRole('button', { name: 'Corrigir nome ou celular' })).toHaveCount(0);
    await expect(page.getByText(`Cliente desde ${hojeBr()}`, { exact: true })).toBeVisible();

    const m = await page.evaluate(() => {
      const raiz = document.documentElement;
      const corpo = document.querySelector('[role="dialog"]') as HTMLElement | null;
      const desde = [...document.querySelectorAll('p,div,span')].find((e) => e.textContent?.startsWith('Cliente desde')) as HTMLElement;
      return {
        pagina: raiz.scrollWidth - raiz.clientWidth,
        dialogo: corpo ? corpo.scrollWidth - corpo.clientWidth : 0,
        desdeDentro: desde ? desde.scrollWidth - desde.clientWidth : 0,
        fimDesde: desde ? desde.getBoundingClientRect().right : 0,
        largura: window.innerWidth,
      };
    });
    expect(m.pagina, 'overflow da página').toBeLessThanOrEqual(0);
    expect(m.dialogo, 'overflow do diálogo').toBeLessThanOrEqual(0);
    expect(m.desdeDentro, 'overflow do texto "Cliente desde"').toBeLessThanOrEqual(0);
    expect(m.fimDesde, '"Cliente desde" dentro da tela').toBeLessThanOrEqual(m.largura);

    await page.screenshot({ path: `${PASTA_SHOTS}/ficha-${tema}.png` });

    // Editar continua levando ao formulário de correção.
    await editar.click();
    await expect(page.getByRole('button', { name: 'Salvar correção' })).toBeVisible();
  });
}
