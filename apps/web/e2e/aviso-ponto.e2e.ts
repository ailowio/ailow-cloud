import { expect, test, type Page } from '@playwright/test';
import { DONO, abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// S27 / F2, F3 / D-G8: aviso de ponto (selo no ícone de Pessoas + texto na tela de Pessoas).
// Relógio do NAVEGADOR congelado/avançado com page.clock (Playwright 1.65); o horário da empresa é gravado pelo próprio
// teste (todos os dias 09:00–17:00) para cobrir o instante simulado em qualquer dia da semana (L-0014/L-0045/L-0049).
// A hora da batida é a do servidor (real): só o DIA dela precisa coincidir com o dia simulado (a regra compara dias).
// Quem bate é um Vendedor novo (sem pontos), porque o Dono do banco compartilhado pode já ter batido hoje.

const TODOS_OS_DIAS = { dias: Array.from({ length: 7 }, () => ({ abre: '09:00', fecha: '17:00' })) };
const PADRAO = { dias: [{ fechado: true }, ...Array.from({ length: 6 }, () => ({ abre: '09:00', fecha: '17:00' }))] };

/** Dia civil de São Paulo de um instante (AAAA-MM-DD). */
const diaSP = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);

const ROTULO_ENTRADA = 'Pessoas — bata seu ponto de entrada';
const ROTULO_SAIDA = 'Pessoas — lembre de marcar a saída';

async function medir(page: Page, aviso: string) {
  return page.evaluate((a) => {
    const raiz = document.querySelector<HTMLElement>(`[data-aviso-ponto="${a}"]`);
    const selo = raiz?.querySelector<HTMLElement>('[class*="Indicator-indicator"]');
    const botao = raiz?.querySelector<HTMLElement>('button');
    if (!raiz || !selo || !botao) return null;
    const r = selo.getBoundingClientRect();
    // Contraste do texto do selo (WCAG): luminância relativa de cor e fundo.
    const lum = (css: string) => {
      const [rr, gg, bb] = (css.match(/[\d.]+/g) ?? ['0', '0', '0']).slice(0, 3).map((v) => {
        const c = Number(v) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * (rr ?? 0) + 0.7152 * (gg ?? 0) + 0.0722 * (bb ?? 0);
    };
    const est = getComputedStyle(selo);
    const [l1, l2] = [lum(est.color), lum(est.backgroundColor)].sort((x, y) => y - x);
    // O selo não pode ser cortado por nenhum ancestral que recorta (overflow != visible) nem sair da janela.
    const cortes: string[] = [];
    for (let el = selo.parentElement; el; el = el.parentElement) {
      const o = getComputedStyle(el);
      if (o.overflowX === 'visible' && o.overflowY === 'visible') continue;
      const c = el.getBoundingClientRect();
      if (r.left < c.left - 0.5 || r.right > c.right + 0.5 || r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5) cortes.push(el.tagName + '.' + el.className);
    }
    const b = botao.getBoundingClientRect();
    return {
      // SU2: o selo mostra "!" (não número) e o conteúdo é decorativo para leitor de tela (aria-hidden).
      textoSelo: selo.textContent?.trim() ?? '',
      decorativo: !!selo.querySelector('[aria-hidden="true"]'),
      fonte: parseFloat(est.fontSize),
      contraste:((l1 ?? 0) + 0.05) / ((l2 ?? 0) + 0.05),
      selo: { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width },
      botao: { l: b.left, r: b.right },
      janela: { w: document.documentElement.clientWidth },
      lateral: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      cortes,
      // O selo fica na quina do bloco e não cobre o ícone (centro do botão): ícone é o 1º svg do botão.
      iconeCoberto: (() => {
        const ic = botao.querySelector('svg')?.getBoundingClientRect();
        return !!ic && r.left < ic.right && r.right > ic.left && r.top < ic.bottom && r.bottom > ic.top;
      })(),
    };
  }, aviso);
}

for (const tema of ['dark', 'light'] as const) {
  test(`aviso de ponto: selo no ícone de Pessoas e texto na tela (${tema})`, async ({ page }) => {
    test.setTimeout(180_000);
    const dono = await entrarComoDono(page);
    expect((await dono.put('/empresa/horario-comercial', { data: TODOS_OS_DIAS })).status()).toBe(200);
    const dia = diaSP(new Date());
    try {
      // Vendedor novo, sem pontos: a sessão do navegador passa a ser a dele.
      const pin = '2468';
      const criado = await dono.post('/usuarios', { data: { nome: `Vend S27 ${sufixoUnico()}`, pin } });
      expect(criado.status(), 'vendedor criado').toBe(201);
      const { id } = (await criado.json()) as { id: string };
      expect((await dono.post('/acesso/pin', { data: { usuario_id: id, pin } })).status(), 'sessão do vendedor').toBe(200);

      await page.context().addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
      // 12:00 em São Paulo (15:00Z) do dia de hoje: dentro do expediente simulado, sem ponto.
      await page.clock.install({ time: new Date(`${dia}T15:00:00Z`) });
      await abrirInicio(page);

      // (a) dentro do expediente e sem ponto ⇒ selo no ícone, com rótulo acessível.
      const grupo = page.getByRole('group', { name: ROTULO_ENTRADA });
      await expect(grupo).toBeVisible();
      await expect(grupo.getByRole('button', { name: 'Pessoas' })).toBeVisible();
      const m1 = await medir(page, 'bater_entrada');
      expect(m1, 'selo medido').not.toBeNull();
      expect(m1?.textoSelo, 'SU2: selo mostra exclamação').toBe('!');
      expect(m1?.decorativo, 'SU2: "!" fica fora do nome acessível').toBe(true);
      expect(m1?.fonte, 'SU2: "!" legível').toBeGreaterThanOrEqual(11);
      expect(m1?.contraste, 'contraste do texto do selo (AA ≥ 4,5)').toBeGreaterThanOrEqual(4.5);
      expect(m1?.lateral, 'sem rolagem lateral').toBe(false);
      expect(m1?.cortes, 'selo cortado por um ancestral').toEqual([]);
      expect(m1?.selo.l).toBeGreaterThanOrEqual(0);
      expect(m1?.selo.r).toBeLessThanOrEqual(m1?.janela.w ?? 0);
      expect(m1?.iconeCoberto, 'selo cobrindo o ícone').toBe(false);
      await page.screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/S27/inicio-entrada-${tema}.png` });
      // SU2: recorte do selo para conferir o "!" a olho (a captura inteira é pequena demais).
      await page.locator('[data-aviso-ponto="bater_entrada"]').screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/SU2/selo-${tema}.png`, scale: 'device' });

      // Tela de Pessoas: texto do aviso + botão de bater em destaque.
      await grupo.getByRole('button', { name: 'Pessoas' }).click();
      const aviso = page.locator('[data-aviso-ponto-tela="bater_entrada"]');
      await expect(aviso).toContainText('Bata seu ponto de entrada');
      await expect(page.getByRole('button', { name: 'Bater entrada' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
      await page.screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/S27/pessoas-entrada-${tema}.png` });

      // Bater a entrada ⇒ o aviso some na hora; a API tem a marca.
      await page.getByRole('button', { name: 'Bater entrada' }).click();
      await expect(page.getByText('Entrada registrada.')).toBeVisible();
      await expect(aviso).toHaveCount(0);
      const estado = (await (await page.context().request.get('/pontos/estado')).json()) as { ultima: { tipo: string; registrado_em: string } | null };
      expect(estado.ultima?.tipo, 'a API gravou a entrada').toBe('entrada');
      // A regra compara o DIA da batida (hora do servidor) com o dia simulado: na virada do dia o teste não prova nada.
      test.skip(diaSP(new Date(estado.ultima?.registrado_em ?? 0)) !== dia, 'o dia de São Paulo virou durante o teste');

      await page.getByRole('button', { name: 'Voltar para Início' }).click();
      await expect(page.getByText('O que vamos fazer?')).toBeVisible();
      await expect(page.locator('[data-aviso-ponto]')).toHaveCount(0);

      // O app trava por inatividade (5 min, medido pelo relógio do navegador): saltar 4 h de uma vez travaria. Por isso a
      // 2ª fase abre uma página nova (mesma sessão) já às 16:42 e só avança 3 min, abaixo do limite de inatividade.
      const marcaEm = Date.parse(estado.ultima?.registrado_em ?? '');
      await page.close();
      const p2 = await page.context().newPage();
      await p2.clock.install({ time: new Date(`${dia}T19:42:00Z`) }); // 16:42 em SP: faltam 18 min
      const buscas = Promise.all([
        p2.waitForResponse((r) => r.url().includes('/pontos/estado')),
        p2.waitForResponse((r) => r.url().includes('/empresa/horario-comercial')),
      ]);
      await abrirInicio(p2);
      await buscas;
      // Deixa o React aplicar os dados antes de afirmar a ausência (dois quadros).
      await p2.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
      await expect(p2.locator('[data-aviso-ponto]')).toHaveCount(0);

      // 3 min depois são 16:45 (fim − 15 min): selo de saída.
      await p2.clock.fastForward('00:03:00');
      const grupoSaida = p2.getByRole('group', { name: ROTULO_SAIDA });
      await expect(grupoSaida).toBeVisible();
      const m2 = await medir(p2, 'marcar_saida');
      expect(m2?.textoSelo, 'SU2: selo de saída mostra exclamação').toBe('!');
      expect(m2?.contraste).toBeGreaterThanOrEqual(4.5);
      expect(m2?.cortes).toEqual([]);
      expect(m2?.lateral).toBe(false);
      await p2.screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/S27/inicio-saida-${tema}.png` });

      await grupoSaida.getByRole('button', { name: 'Pessoas' }).click();
      await expect(p2.locator('[data-aviso-ponto-tela="marcar_saida"]')).toContainText('Lembre de marcar a saída');
      await p2.screenshot({ path: `D:/apps/_scratch/aprimoramento-geral/shots/S27/pessoas-saida-${tema}.png` });

      // A API recusa duas batidas em menos de 30 s (hora real do servidor): espera o intervalo.
      const falta = marcaEm + 31_000 - Date.now();
      if (falta > 0) await new Promise((ok) => setTimeout(ok, falta));

      // Bater a saída ⇒ nenhum aviso, nem na tela nem no ícone.
      await p2.getByRole('button', { name: 'Bater saída' }).click();
      await expect(p2.getByText('Saída registrada.')).toBeVisible();
      await expect(p2.locator('[data-aviso-ponto-tela]')).toHaveCount(0);
      await p2.getByRole('button', { name: 'Voltar para Início' }).click();
      await expect(p2.getByText('O que vamos fazer?')).toBeVisible();
      await expect(p2.locator('[data-aviso-ponto]')).toHaveCount(0);
      await p2.close();
    } finally {
      // A página pode já estar fechada: volta a sessão do Dono direto pela API (mesmo contexto) e restaura o horário.
      await dono.post('/acesso/entrar', { data: DONO });
      await dono.put('/empresa/horario-comercial', { data: PADRAO });
    }
  });
}

test('aviso de ponto: fora do expediente e em dia fechado não há selo', async ({ page }) => {
  test.setTimeout(120_000);
  const dono = await entrarComoDono(page);
  // Todos os dias abrem 09:00–17:00 e o relógio vai para as 20:00 (fora do expediente) de hoje.
  expect((await dono.put('/empresa/horario-comercial', { data: TODOS_OS_DIAS })).status()).toBe(200);
  try {
    const pin = '2468';
    const criado = await dono.post('/usuarios', { data: { nome: `Vend S27b ${sufixoUnico()}`, pin } });
    const { id } = (await criado.json()) as { id: string };
    expect((await dono.post('/acesso/pin', { data: { usuario_id: id, pin } })).status()).toBe(200);
    const dia = diaSP(new Date());
    await page.clock.install({ time: new Date(`${dia}T23:00:00Z`) }); // 20:00 em SP: depois do fechamento
    // Dá tempo da busca terminar antes de afirmar a ausência.
    const buscou = page.waitForResponse((r) => r.url().includes('/pontos/estado'));
    await abrirInicio(page);
    await expect(page.getByRole('button', { name: 'Pessoas' })).toBeVisible();
    await buscou;
    await expect(page.locator('[data-aviso-ponto]')).toHaveCount(0);
  } finally {
    await entrarComoDono(page);
    await dono.put('/empresa/horario-comercial', { data: PADRAO });
  }
});
