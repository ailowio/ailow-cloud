import { expect, test, type Locator, type Page } from '@playwright/test';
import { abrirInicio, criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// S03 · A3, B2 (plano aprimoramentos-geral-2026-12-01): o placeholder nunca é maior que o texto digitado do próprio
// campo e sempre CABE na largura útil dele (sem corte), a 360×640 nos 2 temas. A medida vem do navegador real:
// `getComputedStyle(input, '::placeholder')` e a largura do texto do placeholder medida por canvas com a mesma fonte.
// Campos de texto comuns: placeholder = mesmo tamanho do texto digitado. Campos de dinheiro (texto digitado de 28 px
// em negrito, decisão de produto fora desta sessão): o placeholder fica menor (<= 18 px) e cabe.

const TEMAS = ['dark', 'light'] as const;
const PASTA = 'D:/apps/_scratch/aprimoramento-geral/shots/S03';

interface Medida {
  rotulo: string;
  fonteInput: number;
  fontePlaceholder: number;
  larguraPlaceholder: number;
  larguraUtil: number;
  placeholder: string;
}

async function medir(campo: Locator, rotulo: string): Promise<Medida> {
  await expect(campo, `${rotulo}: campo visível`).toBeVisible();
  return campo.evaluate((el, r) => {
    const input = el as HTMLInputElement;
    const cs = getComputedStyle(input);
    const ph = getComputedStyle(input, '::placeholder');
    const ctx = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
    ctx.font = `${ph.fontStyle} ${ph.fontWeight} ${ph.fontSize} ${ph.fontFamily}`;
    const ls = parseFloat(ph.letterSpacing) || 0;
    const texto = input.placeholder;
    return {
      rotulo: r,
      fonteInput: parseFloat(cs.fontSize),
      fontePlaceholder: parseFloat(ph.fontSize),
      larguraPlaceholder: ctx.measureText(texto).width + ls * texto.length,
      larguraUtil: input.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
      placeholder: texto,
    };
  }, rotulo);
}

function conferir(m: Medida, tema: string, iguais: boolean) {
  const nome = `${tema} · ${m.rotulo} ("${m.placeholder}")`;
  if (iguais) expect(m.fontePlaceholder, `${nome}: placeholder = fonte do texto digitado`).toBe(m.fonteInput);
  else expect(m.fontePlaceholder, `${nome}: placeholder <= fonte do texto digitado`).toBeLessThanOrEqual(Math.min(m.fonteInput, 18));
  expect(m.larguraPlaceholder, `${nome}: placeholder cabe (${m.larguraPlaceholder.toFixed(1)} <= ${m.larguraUtil.toFixed(1)})`).toBeLessThanOrEqual(m.larguraUtil);
}

const continuar = (page: Page) => page.locator('[data-botao="principal"]').click();

for (const tema of TEMAS) {
  test.describe(`placeholder (tema ${tema})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
    });

    test('Novo produto › Quanto custou?: custo geral e lista de custos por variação', async ({ page }) => {
      test.setTimeout(120_000);
      const api = await entrarComoDono(page);
      const s = sufixoUnico();
      const nomeCat = `E2E S03 ${s}`;
      expect((await api.post('/categorias', { data: { nome: nomeCat, atributos: [], tipo: 'produto' } })).status()).toBe(201);
      await abrirInicio(page);
      await page.getByRole('button', { name: 'Produtos' }).first().click();
      await page.getByRole('button', { name: 'Novo produto' }).first().click();
      await page.getByRole('button', { name: nomeCat }).click();
      await continuar(page);
      await page.getByLabel('Nome do modelo').fill(`Peça S03 ${s}`);
      await continuar(page);
      for (const t of ['P', 'M']) await page.getByRole('button', { name: t, exact: true }).click();
      await continuar(page);
      for (const c of ['Preto', 'Nude']) await page.getByRole('button', { name: c, exact: true }).click();
      await continuar(page);
      await continuar(page);
      await expect(page.getByRole('heading', { name: 'Quanto custou?' })).toBeVisible();

      const geral = page.getByLabel('Custo de cada peça');
      conferir(await medir(geral, 'custo geral vazio'), tema, false);
      await geral.pressSequentially('1234567');
      await page.getByRole('button', { name: /Custos diferentes por variação/ }).click();
      const variacao = page.getByLabel('Custo P · Preto', { exact: true });
      const m = await medir(variacao, 'custo por variação');
      // O texto do placeholder é da S14 (B1, "= geral"); aqui só importa que exista e caiba.
      expect(m.placeholder, 'placeholder presente').not.toBe('');
      conferir(m, tema, false);
      await variacao.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${PASTA}/novo-produto-custo-${tema}.png` });
    });

    test('Fechamento da venda: celular e desconto em reais', async ({ page }) => {
      test.setTimeout(90_000);
      const api = await entrarComoDono(page);
      const s = sufixoUnico();
      const peca = await criarPeca(api, s, 5);
      await abrirInicio(page);
      await page.getByRole('button', { name: 'Vendas' }).click();
      await page.locator('label', { hasText: 'Lista' }).click(); // D-G12/C1: a Nova venda abre no Catálogo
      await page.getByLabel('Buscar').fill(peca.codigo);
      await page.locator('[data-toque="peca"]', { hasText: peca.codigo }).click();
      await page.getByRole('button', { name: 'Finalizar', exact: true }).click();
      conferir(await medir(page.getByLabel('Celular do cliente'), 'celular do cliente'), tema, true);
      await page.getByLabel('Celular do cliente').fill(`119${s}`);
      await page.locator('[data-desconto-modos]').getByRole('button', { name: 'Desconto em reais' }).click();
      conferir(await medir(page.getByLabel('Desconto em reais', { exact: true }).last(), 'desconto em reais'), tema, true);
      await page.screenshot({ path: `${PASTA}/fechamento-${tema}.png` });
    });

    test('Novo cliente: nome e celular', async ({ page }) => {
      test.setTimeout(60_000);
      await entrarComoDono(page);
      await abrirInicio(page);
      await page.getByRole('button', { name: 'Clientes' }).first().click();
      await page.getByRole('button', { name: 'Novo cliente' }).first().click();
      const nome = page.getByLabel('Nome');
      conferir(await medir(nome, 'nome do cliente'), tema, true);
      await page.screenshot({ path: `${PASTA}/novo-cliente-nome-${tema}.png` });
      await nome.fill(`Cliente S03 ${sufixoUnico()}`);
      await continuar(page);
      const celular = page.getByLabel('Celular com DDD');
      conferir(await medir(celular, 'celular do cliente (novo)'), tema, true);
      await page.screenshot({ path: `${PASTA}/novo-cliente-celular-${tema}.png` });
    });
  });
}
