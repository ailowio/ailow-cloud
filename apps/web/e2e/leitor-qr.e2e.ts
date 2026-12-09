import { expect, test, type Page } from '@playwright/test';
import { matrizQr } from '../src/lib/qr';
import { criarPeca, entrarComoDono, sufixoUnico } from './apoio';

// RF-VEN-02 no iPhone: a câmera da Nova venda lê o QR da etiqueta mesmo sem BarcodeDetector (Safari), pelo ZXing
// servido do nosso domínio. A câmera é falsa: um <canvas> desenhando o QR (mesmo gerador das etiquetas) vira o
// stream do getUserMedia. Service worker bloqueado: assim o page.route e o registro de requisições veem tudo.
test.use({ serviceWorkers: 'block' });

// Prova de viabilidade (2026-12-09): o WebKit do Playwright no Windows não tem canvas.captureStream nem
// navigator.mediaDevices; no Linux (CI) tem. Aqui o motivo fica escrito, não escondido.
test.skip(
  ({ browserName }) => browserName === 'webkit' && process.platform === 'win32',
  'WebKit do Playwright no Windows não tem canvas.captureStream: o leitor-qr no WebKit roda no Linux (CI)',
);

async function cameraFalsaComQr(page: Page, texto: string): Promise<void> {
  await page.addInitScript((matriz: boolean[][]) => {
    const escala = 8;
    const borda = 4;
    const lado = (matriz.length + borda * 2) * escala;
    if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: {}, configurable: true });
    // Em contexto seguro (127.0.0.1, como no CI) o WebKit tem MediaDevices próprio e ignora a atribuição na instância:
    // a troca tem de ser no protótipo, senão o app abre a câmera real (inexistente no CI) e o teste falha.
    const alvo =
      typeof MediaDevices === 'function' && navigator.mediaDevices instanceof MediaDevices
        ? MediaDevices.prototype
        : navigator.mediaDevices;
    alvo.getUserMedia = async () => {
      const tela = document.createElement('canvas');
      tela.width = lado;
      tela.height = lado;
      const g = tela.getContext('2d') as CanvasRenderingContext2D;
      const desenhar = () => {
        g.fillStyle = '#fff';
        g.fillRect(0, 0, lado, lado);
        g.fillStyle = '#000';
        matriz.forEach((linha, y) =>
          linha.forEach((escuro, x) => {
            if (escuro) g.fillRect((x + borda) * escala, (y + borda) * escala, escala, escala);
          }),
        );
      };
      desenhar();
      setInterval(desenhar, 100);
      return tela.captureStream(10);
    };
  }, matrizQr(texto));
}

async function abrirNovaVenda(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByText('O que vamos fazer?')).toBeVisible();
  await page.getByRole('button', { name: 'Vendas' }).click();
}

test('lê o QR da etiqueta pela câmera e põe a peça no carrinho, sem sair do domínio', async ({ page, browserName, baseURL }) => {
  const api = await entrarComoDono(page);
  const peca = await criarPeca(api, sufixoUnico(), 3);
  await cameraFalsaComQr(page, peca.codigo);
  const pedidos: string[] = [];
  page.on('request', (r) => pedidos.push(r.url()));

  await abrirNovaVenda(page);
  await page.getByRole('button', { name: 'Escanear' }).click();
  await expect(page.getByRole('button', { name: 'Carrinho com 1 item. Abrir resumo.' })).toBeVisible({ timeout: 10_000 });

  const origem = new URL(baseURL as string).origin;
  const deFora = pedidos.filter((u) => /^https?:/.test(u) && new URL(u).origin !== origem);
  expect(deFora, 'nenhuma requisição para fora do domínio (sem CDN)').toEqual([]);
  if (browserName === 'webkit') {
    const wasm = pedidos.filter((u) => /^https?:/.test(u) && new URL(u).pathname.startsWith('/assets/') && u.endsWith('.wasm'));
    expect(wasm.length, 'no WebKit o QR foi lido pelo ZXing servido de /assets/').toBeGreaterThan(0);
  }
});

test('canário: sem o .wasm o leitor avisa e deixa voltar ao carrinho', async ({ page }) => {
  await entrarComoDono(page);
  await cameraFalsaComQr(page, 'QUALQUER');
  await page.route('**/*.wasm', (rota) => rota.abort());
  await page.goto('/');
  await expect(page.getByText('O que vamos fazer?')).toBeVisible();
  const nativoLeQr = await page.evaluate(async () => {
    const B = (globalThis as { BarcodeDetector?: { getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
    return B?.getSupportedFormats ? (await B.getSupportedFormats()).includes('qr_code') : false;
  });
  test.skip(nativoLeQr, 'navegador com leitor nativo de QR não carrega o ZXing: o canário não se aplica');

  await page.getByRole('button', { name: 'Vendas' }).click();
  await page.getByRole('button', { name: 'Escanear' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Não consegui carregar o leitor de QR' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Voltar ao carrinho' }).click();
  await expect(page.getByRole('button', { name: 'Escanear' })).toBeVisible();
});
