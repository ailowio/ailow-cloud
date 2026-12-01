import { expect, test } from '@playwright/test';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// PR07 (plano "Aprimoramentos produtos 01/12"): categoria e cor em Filtros são listas de opções na UI do app, não o
// select nativo. 360×640, 2 temas: alvo ≥ 44 px, marcada com aria-checked, sem rolagem horizontal, lista longa (> 12)
// rola dentro do próprio grupo e o botão Aplicar continua alcançável. E2E_CAPTURAS=<pasta> salva screenshots.

const pasta = process.env.E2E_CAPTURAS;
const letras = (s: string) => s.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);

for (const tema of ['dark', 'light'] as const) {
  test(`PR07 (tema ${tema}): categoria e cor em listas próprias, 44 px, 360 px sem estouro e lista longa rola por dentro`, async ({ page }) => {
    const api = await entrarComoDono(page);
    const sufixo = sufixoUnico();
    const nomes: string[] = [];
    for (let i = 0; i < 14; i++) {
      const nome = `E2E Lista ${letras(sufixo)} ${String.fromCharCode(65 + i)}`;
      const r = await api.post('/categorias', { data: { nome, atributos: [], tipo: 'produto' } });
      expect(r.status(), `categoria ${nome}`).toBe(201);
      nomes.push(nome);
    }
    const cor = `Lx${letras(sufixo)}`;
    expect((await api.post('/opcoes-grade', { data: { tipo: 'cor', nome: cor } })).status()).toBe(201);

    await page.addInitScript((t) => {
      localStorage.setItem('mantine-color-scheme-value', t);
      localStorage.removeItem('ailow-produtos-visao');
    }, tema);
    await abrirInicio(page);
    await page.getByRole('button', { name: 'Produtos' }).first().click();
    await expect(page.getByLabel('Buscar produto')).toBeVisible();
    await page.getByRole('button', { name: /^Filtros/ }).click();
    const dialogo = page.getByRole('dialog', { name: 'Filtros' });
    await expect(dialogo.locator('[data-filtros-produtos]')).toBeVisible();

    // Nada de select nativo no painel.
    await expect(dialogo.locator('select')).toHaveCount(0);

    const categorias = dialogo.getByRole('radiogroup', { name: 'Categoria' });
    const cores = dialogo.getByRole('radiogroup', { name: 'Cor' });
    // "Todas" é a primeira opção e começa marcada.
    await expect(categorias.getByRole('radio').first()).toHaveText('Todas');
    await expect(categorias.getByRole('radio').first()).toHaveAttribute('aria-checked', 'true');
    await expect(cores.getByRole('radio').first()).toHaveText('Todas');

    // Alvo de toque ≥ 44 px em todas as opções, nos dois grupos.
    for (const grupo of [categorias, cores]) {
      const alturas = await grupo.getByRole('radio').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
      for (const h of alturas) expect(h).toBeGreaterThanOrEqual(44);
    }

    // Lista longa (> 12 opções): rola dentro do próprio grupo, sem esticar o painel.
    const medidas = await categorias.evaluate((el) => ({
      rolagem: el.scrollHeight > el.clientHeight,
      estilo: getComputedStyle(el).overflowY,
      sobraH: el.scrollWidth - el.clientWidth,
    }));
    expect(medidas.estilo).toBe('auto');
    expect(medidas.rolagem).toBe(true);
    expect(medidas.sobraH).toBeLessThanOrEqual(0);

    // Escolher marca só a opção tocada (aria-checked) e desmarca "Todas".
    const ultima = categorias.getByRole('radio', { name: nomes[13] as string, exact: true });
    await ultima.scrollIntoViewIfNeeded();
    await ultima.click();
    await expect(ultima).toHaveAttribute('aria-checked', 'true');
    await expect(categorias.getByRole('radio', { name: 'Todas', exact: true })).toHaveAttribute('aria-checked', 'false');
    await cores.getByRole('radio', { name: cor, exact: true }).click();
    await expect(cores.getByRole('radio', { name: cor, exact: true })).toHaveAttribute('aria-checked', 'true');

    // Sem estouro horizontal: documento, painel e cada opção dentro da largura do painel.
    const sobra = await page.evaluate(() => {
      const d = document.querySelector('[role="dialog"]') as HTMLElement;
      const caixa = d.getBoundingClientRect();
      const fora = [...d.querySelectorAll('[role="radio"]')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.right > caixa.right + 0.5 || r.left < caixa.left - 0.5;
      }).length;
      return {
        documento: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        painel: d.scrollWidth - d.clientWidth,
        fora,
      };
    });
    expect(sobra.documento).toBeLessThanOrEqual(0);
    expect(sobra.painel).toBeLessThanOrEqual(0);
    expect(sobra.fora).toBe(0);

    // O botão Aplicar fica alcançável e dentro da janela de 360×640 depois de rolar o painel.
    const aplicar = dialogo.getByRole('button', { name: 'Aplicar' });
    await aplicar.scrollIntoViewIfNeeded();
    const caixa = await aplicar.boundingBox();
    expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect((caixa?.y ?? 0) + (caixa?.height ?? 0)).toBeLessThanOrEqual(640);
    if (pasta) await page.screenshot({ path: `${pasta}/pr07-filtros-${tema}.png` });

    // Aplicar manda a categoria e a cor escolhidas para a API.
    const pedido = page.waitForRequest((r) => /\/produtos\?/.test(r.url()) && r.url().includes('categoria_id=') && r.url().includes(`cor=${cor}`));
    await aplicar.click();
    await pedido;
    await expect(page.getByRole('button', { name: `Tirar filtro Cor: ${cor}` })).toBeVisible();
  });
}
