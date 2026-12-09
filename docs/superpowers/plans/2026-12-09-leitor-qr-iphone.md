# Leitor de QR no iPhone (Safari/WebKit) — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a câmera da Nova venda lê o QR das etiquetas do Ailow também no Safari do iPhone, e os fluxos críticos passam a ter E2E no motor WebKit.

**Architecture:** `detector-qr.ts` escolhe o leitor: o `BarcodeDetector` nativo quando ele lê `qr_code`, senão o ZXing em WebAssembly (`barcode-detector/ponyfill`), carregado por `import()` dinâmico de `zxing-qr.ts`, com o `.wasm` servido de `/assets/` do nosso domínio. O `Scanner.tsx` só troca a origem do detector e ganha os estados "preparando" e "falha do leitor". O Playwright ganha um projeto `webkit` restrito aos 4 fluxos críticos + `leitor-qr`.

**Tech Stack:** React 19 + Mantine 9 (Vite 8), Vitest 5 (ambiente `node`), Playwright 1.65.0, `barcode-detector` 3.2.5 + `zxing-wasm` 3.1.8, nginx-unprivileged 1.31.7.

**Spec:** `docs/superpowers/specs/2026-12-09-leitor-qr-iphone-design.md`

## Global Constraints

- Tier B. Test-first: teste vermelho **pelo motivo certo** antes do código; nunca alterar expectativa de teste existente para passar.
- Versões **exatas**: `"barcode-detector": "3.2.5"`, `"zxing-wasm": "3.1.8"` (a mesma que o `barcode-detector` exige; não pode haver duas cópias).
- Ler **só** `qr_code`. O `.wasm` **nunca** vem de CDN: sempre `/assets/` do próprio domínio.
- Viewport dos E2E 360×640, `locale: 'pt-BR'`; dados do teste criados pelo próprio teste com sufixo único (L-0025, L-0008).
- Textos da tela (exatos): `Preparando a câmera…` · `Não consegui carregar o leitor de QR. Confira a internet ou use Buscar.` · `Não consegui abrir a câmera. Libere o acesso ou use Buscar.` · `Este aparelho não abre a câmera aqui. Use Buscar e digite o código.`
- Código só com Write/Edit (L-0002). Sem migração, sem mexer na API, sem `git stash`/checkout de outro branch.
- Fato da prova de viabilidade (2026-12-09): no WebKit do Playwright **para Windows** não existem `navigator.mediaDevices` nem `canvas.captureStream`; no WebKit **Linux** (imagem `mcr.microsoft.com/playwright:v1.65.0-noble`, igual ao CI) a câmera falsa + ZXing leu o QR em 226 ms. Logo, o `leitor-qr` no WebKit roda no Linux (CI); no Windows ele é pulado com motivo escrito.
- Servidores locais: ao parar, liberar as portas (L-0012); não matar processos `com.docker.*`/`wslrelay`.

---

### Task 1: Dependências + prova de que o ZXing lê as etiquetas do app

**Files:**
- Modify: `apps/web/package.json` (dependencies)
- Modify: `package-lock.json` (gerado pelo npm)
- Create: `apps/web/src/telas/vendas/leitura-qr-etiqueta.test.ts`

**Interfaces:**
- Consumes: `matrizQr(texto: string): boolean[][]` e `BORDA_QR` de `apps/web/src/lib/qr.ts` (já existem).
- Produces: dependências `barcode-detector@3.2.5` e `zxing-wasm@3.1.8` instaladas no workspace `@ailow/web`.

- [ ] **Step 1: Preparar a worktree e medir o tamanho atual do app (linha de base)**

```bash
cd D:/apps/_wt-leitor-qr
npm ci
npm run build:shared
npm run build -w @ailow/web 2>&1 | tee C:/Users/pedro/AppData/Local/Temp/claude/s/495761897551/scratchpad/build-antes.txt
```
Esperado: build ok. Anotar a linha `dist/assets/index-*.js` (tamanho e gzip) do arquivo acima: é a linha de base do critério 3.

- [ ] **Step 2: Escrever o teste que falha**

`apps/web/src/telas/vendas/leitura-qr-etiqueta.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { beforeAll, describe, expect, it } from 'vitest';
import { prepareZXingModule, readBarcodesFromImageData } from 'zxing-wasm/reader';
import { BORDA_QR, matrizQr } from '../../lib/qr';

// Prova de que o ZXing (o leitor usado no iPhone, onde o Safari não tem BarcodeDetector) lê o QR que o PRÓPRIO app
// imprime nas etiquetas (`lib/qr.ts`, ecc M). Roda no Node: o .wasm é instanciado a partir do arquivo do pacote.
const ESCALA = 6;

function imagem(matriz: boolean[][] | null, modulos = 25): ImageData {
  const lado = ((matriz?.length ?? modulos) + BORDA_QR * 2) * ESCALA;
  const data = new Uint8ClampedArray(lado * lado * 4).fill(255);
  matriz?.forEach((linha, y) =>
    linha.forEach((escuro, x) => {
      if (!escuro) return;
      for (let dy = 0; dy < ESCALA; dy += 1)
        for (let dx = 0; dx < ESCALA; dx += 1) {
          const i = (((y + BORDA_QR) * ESCALA + dy) * lado + (x + BORDA_QR) * ESCALA + dx) * 4;
          data[i] = 0;
          data[i + 1] = 0;
          data[i + 2] = 0;
        }
    }),
  );
  return { data, width: lado, height: lado, colorSpace: 'srgb' } as unknown as ImageData;
}

beforeAll(async () => {
  const wasm = readFileSync(createRequire(import.meta.url).resolve('zxing-wasm/reader/zxing_reader.wasm'));
  await prepareZXingModule({
    overrides: {
      instantiateWasm(imports: WebAssembly.Imports, pronto: (instancia: WebAssembly.Instance) => void) {
        void WebAssembly.instantiate(wasm, imports).then(({ instance }) => pronto(instance));
        return {};
      },
    },
    fireImmediately: true,
  });
});

describe('ZXing lê o QR das etiquetas do app (RF-VEN-02 no iPhone)', () => {
  it.each(['P0001-M', '1234567890', 'VESTIDO-LONGO-AZUL-MARINHO-TAMANHO-GG-01'])(
    'devolve exatamente o código gravado: %s',
    async (codigo) => {
      const lidos = await readBarcodesFromImageData(imagem(matrizQr(codigo)), { formats: ['QRCode'] });
      expect(lidos.map((l) => l.text)).toEqual([codigo]);
    },
  );

  it('imagem sem QR não devolve leitura', async () => {
    const lidos = await readBarcodesFromImageData(imagem(null), { formats: ['QRCode'] });
    expect(lidos).toEqual([]);
  });
});
```

- [ ] **Step 3: Rodar e ver falhar pelo motivo certo**

Run: `npx vitest run src/telas/vendas/leitura-qr-etiqueta.test.ts` (em `apps/web`)
Esperado: FAIL com `Failed to resolve import "zxing-wasm/reader"` (ou `Cannot find package 'zxing-wasm'`).

- [ ] **Step 4: Instalar as dependências com versão exata**

```bash
npm install -w @ailow/web --save-exact barcode-detector@3.2.5 zxing-wasm@3.1.8
npm ls zxing-wasm
```
Esperado: `npm ls` mostra **uma** `zxing-wasm@3.1.8` (deduped sob `barcode-detector`). `apps/web/package.json` ganha `"barcode-detector": "3.2.5"` e `"zxing-wasm": "3.1.8"` (sem `^`).

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run src/telas/vendas/leitura-qr-etiqueta.test.ts` (em `apps/web`)
Esperado: 4 testes PASS.

- [ ] **Step 6: Canário (L-0006)**

Trocar temporariamente, com Edit, `expect(lidos.map((l) => l.text)).toEqual([codigo]);` por `expect(lidos.map((l) => l.text)).toEqual([codigo + 'X']);`, rodar o mesmo comando e confirmar **3 FAIL**; desfazer com Edit e confirmar 4 PASS de novo.

- [ ] **Step 7: Commit**

```bash
git add apps/web/package.json package-lock.json apps/web/src/telas/vendas/leitura-qr-etiqueta.test.ts
git commit -m "test(vendas): ZXing lê o QR das etiquetas do app (leitor do iPhone)"
```
(Corpo do commit termina com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.)

---

### Task 2: `detector-qr.ts` — escolha do leitor (nativo × ZXing) + carregador do ZXing

**Files:**
- Create: `apps/web/src/telas/vendas/detector-qr.ts`
- Create: `apps/web/src/telas/vendas/zxing-qr.ts`
- Test: `apps/web/src/telas/vendas/detector-qr.test.ts`

**Interfaces:**
- Produces (usado pela Task 3):
  - `interface DetectorDeCodigo { detect: (video: HTMLVideoElement) => Promise<{ rawValue: string }[]> }`
  - `interface ConstrutorNativo { new (opcoes: { formats: string[] }): DetectorDeCodigo; getSupportedFormats?: () => Promise<readonly string[]> }`
  - `interface FontesDoDetector { nativo: () => ConstrutorNativo | undefined; carregarZxing: () => Promise<DetectorDeCodigo> }`
  - `criarDetectorQr(fontes?: FontesDoDetector): Promise<DetectorDeCodigo>` — rejeita se o ZXing não carregar.
  - `carregarDetectorZxing(): Promise<DetectorDeCodigo>` em `zxing-qr.ts` (só por `import()` dinâmico).

- [ ] **Step 1: Escrever o teste que falha**

`apps/web/src/telas/vendas/detector-qr.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { criarDetectorQr, type ConstrutorNativo, type DetectorDeCodigo, type FontesDoDetector } from './detector-qr';

const ZXING: DetectorDeCodigo = { detect: async () => [{ rawValue: 'zxing' }] };

function nativoQueLe(formatos: readonly string[] | 'falha'): ConstrutorNativo {
  return class {
    static getSupportedFormats = async () => {
      if (formatos === 'falha') throw new Error('sem suporte');
      return formatos;
    };
    async detect() {
      return [{ rawValue: 'nativo' }];
    }
  } as unknown as ConstrutorNativo;
}

function fontes(nativo: ConstrutorNativo | undefined): FontesDoDetector & { zxingCarregado: () => boolean } {
  let carregou = false;
  return {
    nativo: () => nativo,
    carregarZxing: async () => {
      carregou = true;
      return ZXING;
    },
    zxingCarregado: () => carregou,
  };
}

async function quemLe(f: FontesDoDetector): Promise<string> {
  const detector = await criarDetectorQr(f);
  return (await detector.detect({} as HTMLVideoElement))[0]!.rawValue;
}

describe('criarDetectorQr: escolhe o leitor de QR', () => {
  it('usa o nativo quando ele lê qr_code (Android/Chrome) e não baixa o ZXing', async () => {
    const f = fontes(nativoQueLe(['ean_13', 'qr_code']));
    expect(await quemLe(f)).toBe('nativo');
    expect(f.zxingCarregado()).toBe(false);
  });

  it('usa o ZXing quando o nativo existe mas não lê qr_code', async () => {
    expect(await quemLe(fontes(nativoQueLe(['ean_13'])))).toBe('zxing');
  });

  it('usa o ZXing quando o nativo falha ao listar os formatos', async () => {
    expect(await quemLe(fontes(nativoQueLe('falha')))).toBe('zxing');
  });

  it('usa o ZXing quando não há leitor nativo (Safari do iPhone)', async () => {
    expect(await quemLe(fontes(undefined))).toBe('zxing');
  });

  it('propaga a falha quando o ZXing não carrega (o Scanner mostra a mensagem)', async () => {
    const f: FontesDoDetector = { nativo: () => undefined, carregarZxing: () => Promise.reject(new Error('wasm')) };
    await expect(criarDetectorQr(f)).rejects.toThrow('wasm');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/telas/vendas/detector-qr.test.ts` (em `apps/web`)
Esperado: FAIL com `Failed to resolve import "./detector-qr"`.

- [ ] **Step 3: Implementar `detector-qr.ts`**

```ts
/** O que o Scanner precisa de um leitor de QR: a mesma forma do BarcodeDetector nativo. */
export interface DetectorDeCodigo {
  detect: (video: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}

export interface ConstrutorNativo {
  new (opcoes: { formats: string[] }): DetectorDeCodigo;
  getSupportedFormats?: () => Promise<readonly string[]>;
}

export interface FontesDoDetector {
  nativo: () => ConstrutorNativo | undefined;
  carregarZxing: () => Promise<DetectorDeCodigo>;
}

const FONTES_DO_APARELHO: FontesDoDetector = {
  nativo: () => (globalThis as { BarcodeDetector?: ConstrutorNativo }).BarcodeDetector,
  // import() dinâmico: o ZXing (JS + .wasm) vira um pedaço separado e só é baixado por quem precisa.
  carregarZxing: () => import('./zxing-qr').then((m) => m.carregarDetectorZxing()),
};

/**
 * RF-VEN-02: leitor do QR da etiqueta. Nativo quando o aparelho lê `qr_code` (Android/Chrome); senão o ZXing em
 * WebAssembly (Safari do iPhone, que não tem BarcodeDetector). Rejeita se o ZXing não carregar.
 */
export async function criarDetectorQr(fontes: FontesDoDetector = FONTES_DO_APARELHO): Promise<DetectorDeCodigo> {
  const Nativo = fontes.nativo();
  if (Nativo) {
    const formatos = await (Nativo.getSupportedFormats?.() ?? Promise.resolve([] as readonly string[])).catch(
      () => [] as readonly string[],
    );
    if (formatos.includes('qr_code')) return new Nativo({ formats: ['qr_code'] });
  }
  return fontes.carregarZxing();
}
```

- [ ] **Step 4: Implementar `zxing-qr.ts`**

```ts
import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill';
import urlDoWasm from 'zxing-wasm/reader/zxing_reader.wasm?url';
import type { DetectorDeCodigo } from './detector-qr';

/**
 * ZXing em WebAssembly para aparelho sem leitor nativo de QR (Safari do iPhone). O .wasm sai do NOSSO domínio
 * (`/assets/`, com hash, guardado pelo service worker), nunca de CDN. `fireImmediately` carrega já: se falhar
 * (sem internet na 1ª vez), a promessa rejeita e o Scanner avisa, em vez de a leitura falhar calada a cada quadro.
 */
export async function carregarDetectorZxing(): Promise<DetectorDeCodigo> {
  await prepareZXingModule({
    overrides: {
      locateFile: (caminho: string, prefixo: string) => (caminho.endsWith('.wasm') ? urlDoWasm : prefixo + caminho),
    },
    fireImmediately: true,
  });
  return new BarcodeDetector({ formats: ['qr_code'] });
}
```

- [ ] **Step 5: Rodar testes, tipos e build**

```bash
cd apps/web
npx vitest run src/telas/vendas/detector-qr.test.ts
npm run typecheck
npm run build 2>&1 | tee C:/Users/pedro/AppData/Local/Temp/claude/s/495761897551/scratchpad/build-depois-t2.txt
```
Esperado: 5 PASS; typecheck sem erro; o build lista `dist/assets/zxing_reader-<hash>.wasm` (~924 KB). **Neste ponto nada importa `detector-qr.ts` ainda**, então o chunk dinâmico do ZXing só aparece depois da Task 3.
Se o typecheck reclamar do tipo de `BarcodeDetector` × `DetectorDeCodigo` (parâmetro do `detect`), envolver: `const leitor = new BarcodeDetector({ formats: ['qr_code'] }); return { detect: (video) => leitor.detect(video) };`.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/telas/vendas/detector-qr.ts apps/web/src/telas/vendas/zxing-qr.ts apps/web/src/telas/vendas/detector-qr.test.ts
git commit -m "feat(vendas): escolhe leitor de QR nativo ou ZXing (iPhone)"
```

---

### Task 3: E2E `leitor-qr` (vermelho) + `Scanner.tsx` usando `criarDetectorQr` (verde)

**Files:**
- Create: `apps/web/e2e/leitor-qr.e2e.ts`
- Modify: `apps/web/src/telas/vendas/Scanner.tsx` (arquivo inteiro, 74 linhas)

**Interfaces:**
- Consumes: `criarDetectorQr`, `DetectorDeCodigo` (Task 2); `matrizQr` (`src/lib/qr.ts`); `entrarComoDono`, `criarPeca`, `sufixoUnico` (`e2e/apoio.ts`).
- Produces: nenhum símbolo novo; o `Scanner` mantém `Scanner(props: { aoCodigo: (codigo: string) => void; aoFechar: () => void })`.

- [ ] **Step 1: Escrever o E2E**

`apps/web/e2e/leitor-qr.e2e.ts`:

```ts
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
    navigator.mediaDevices.getUserMedia = async () => {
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
```

- [ ] **Step 2: Subir o ambiente de dev e ver o E2E falhar pelo motivo certo**

Conferir portas livres antes (L-0012): `Get-NetTCPConnection -LocalPort 5173,3000 -State Listen -ErrorAction SilentlyContinue`. Em segundo plano: `npm run dev:db`, `npm run dev:seed` (1ª vez nesta worktree), `npm run dev:api`, `npm run dev:web`. Depois:

```bash
npx playwright install chromium-headless-shell webkit
npm run e2e -w @ailow/web -- leitor-qr --project=chromium
```
Esperado: o 1º teste FAIL esperando `Carrinho com 1 item` (o Scanner atual mostra "Este aparelho não lê QR…" porque o Chromium headless não tem `BarcodeDetector`). O canário FAIL esperando `Não consegui carregar o leitor de QR`. **Se o 1º teste passar aqui** (headless com nativo que lê QR), registrar isso no relatório: o vermelho fica provado pelo canário e pelo CI Linux.

- [ ] **Step 3: Reescrever `Scanner.tsx`**

```tsx
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Group, Loader, Stack, Text } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import { criarDetectorQr, type DetectorDeCodigo } from './detector-qr';

const SEM_CAMERA = 'Este aparelho não abre a câmera aqui. Use Buscar e digite o código.';
const SEM_LEITOR = 'Não consegui carregar o leitor de QR. Confira a internet ou use Buscar.';
const CAMERA_NEGADA = 'Não consegui abrir a câmera. Libere o acesso ou use Buscar.';

/**
 * RF-VEN-02: abre a câmera e lê o QR da etiqueta. Leitor nativo quando o aparelho tem; no iPhone (Safari sem
 * BarcodeDetector) o ZXing em WebAssembly, baixado do nosso domínio na 1ª vez (ver `detector-qr.ts`).
 */
export function Scanner(props: { aoCodigo: (codigo: string) => void; aoFechar: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const aoCodigo = useRef(props.aoCodigo);
  aoCodigo.current = props.aoCodigo;
  const [erro, setErro] = useState<string | null>(null);
  const [preparando, setPreparando] = useState(true);

  useEffect(() => {
    let parado = false;
    let stream: MediaStream | null = null;
    const parar = () => {
      parado = true;
      for (const faixa of stream?.getTracks() ?? []) faixa.stop();
    };
    const falhar = (mensagem: string) => {
      if (parado) return;
      setErro(mensagem);
      setPreparando(false);
    };
    void (async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return falhar(SEM_CAMERA);
      let detector: DetectorDeCodigo;
      try {
        detector = await criarDetectorQr();
      } catch {
        return falhar(SEM_LEITOR);
      }
      if (parado) return;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const video = videoRef.current;
        if (!video || parado) return parar();
        video.srcObject = stream;
        await video.play();
        if (!parado) setPreparando(false);
        const ler = async () => {
          if (parado || !videoRef.current) return;
          const achados = await detector.detect(videoRef.current).catch(() => []);
          const codigo = achados[0]?.rawValue?.trim();
          if (codigo) {
            parar();
            aoCodigo.current(codigo);
            return;
          }
          requestAnimationFrame(() => void ler());
        };
        void ler();
      } catch {
        falhar(CAMERA_NEGADA);
      }
    })();
    return parar;
  }, []);

  return (
    <Stack gap="md">
      {erro ? (
        <Alert color="red" icon={<IconAlertCircle />} role="alert">
          {erro}
        </Alert>
      ) : (
        <>
          {preparando && (
            <Group gap="xs" justify="center">
              <Loader size="sm" />
              <Text>Preparando a câmera…</Text>
            </Group>
          )}
          <video ref={videoRef} muted playsInline aria-label="Câmera lendo a etiqueta" style={{ width: '100%', borderRadius: 12 }} />
        </>
      )}
      <Button h={48} variant="default" onClick={props.aoFechar}>
        Voltar ao carrinho
      </Button>
    </Stack>
  );
}
```

- [ ] **Step 4: Ver o E2E passar (Chromium e WebKit local)**

```bash
npm run e2e -w @ailow/web -- leitor-qr --project=chromium
```
Esperado: 2 PASS. (O projeto `webkit` só existe depois da Task 4; no Windows ele pularia este arquivo de qualquer forma.)
Se o canário ficar esperando a mensagem até o timeout (o `prepareZXingModule` não rejeitou com o `.wasm` abortado), **parar e relatar**: a correção seria um limite de tempo no `carregarDetectorZxing`, e isso é decisão a registrar, não improviso.

- [ ] **Step 5: Testes unitários, tipos e layout em 360 px (L-0015)**

```bash
npm run test -w @ailow/web
npm run typecheck -w @ailow/web
```
Esperado: tudo PASS. Abrir a Nova venda › Escanear no dev a 360×640 (Playwright `page.screenshot` nos 2 temas, `scrollWidth <= clientWidth` na tela do leitor) e olhar o screenshot antes do commit.

- [ ] **Step 6: Commit**

```bash
git add apps/web/e2e/leitor-qr.e2e.ts apps/web/src/telas/vendas/Scanner.tsx
git commit -m "feat(vendas): leitor de QR funciona sem BarcodeDetector (iPhone)"
```

---

### Task 4: Projeto WebKit no Playwright + CI

**Files:**
- Modify: `apps/web/playwright.config.ts` (arquivo inteiro)
- Modify: `.github/workflows/ci.yml` (job `e2e`, passo "navegador do Playwright" e nome do passo seguinte)
- Modify: `scripts/e2e.sh` (só o `echo` antes do Playwright e o comentário de instalação)
- Modify: `apps/web/e2e/README.md` (como rodar o WebKit)

**Interfaces:**
- Consumes: arquivos E2E existentes `venda-toques`, `receber-compra`, `ponto`, `cancelar-venda` e o novo `leitor-qr`.
- Produces: projetos Playwright `chromium` (suíte inteira) e `webkit` (5 arquivos).

- [ ] **Step 1: Reescrever `playwright.config.ts`**

```ts
import { defineConfig } from '@playwright/test';

// E2E em navegador real, no celular da loja (360×640, RNF-05). Não sobe nada sozinho: precisa do ambiente
// de desenvolvimento no ar (`npm run dev:db`, `dev:api`, `dev:web`) com a empresa de exemplo (`dev:seed`) ou da stack
// efêmera de `scripts/e2e.sh` (E2E_BASE_URL, E2E_EMAIL, E2E_SENHA).
// Outro endereço: E2E_BASE_URL. Arquivos `*.e2e.ts` para o Vitest (`*.test.ts`) nunca os pegar.
// Dois motores: Chromium roda a suíte inteira; WebKit (motor do Safari do iPhone) roda os 4 fluxos críticos (RNF-04)
// e o leitor de QR. WebKit do Playwright não é o iPhone: o aceite final do leitor é no aparelho.
const FLUXOS_NO_WEBKIT = /[\\/](venda-toques|receber-compra|ponto|cancelar-venda|leitor-qr)\.e2e\.ts$/;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    viewport: { width: 360, height: 640 },
    locale: 'pt-BR',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' }, testMatch: FLUXOS_NO_WEBKIT },
  ],
});
```

- [ ] **Step 2: Conferir que o WebKit pega exatamente os 5 arquivos**

Run: `npx playwright test --list --project=webkit` (em `apps/web`)
Esperado: só testes de `venda-toques`, `receber-compra`, `ponto`, `cancelar-venda` e `leitor-qr` (nada de `aviso-ponto`). E `npx playwright test --list --project=chromium | Select-Object -Last 1` com o mesmo total de antes + 2 (os do `leitor-qr`).

- [ ] **Step 3: Rodar os 4 fluxos críticos no WebKit (dev local)**

Run: `npm run e2e -w @ailow/web -- --project=webkit`
Esperado: 4 fluxos PASS; `leitor-qr` SKIPPED no Windows com o motivo escrito.
**Se algum fluxo crítico falhar:** abrir o trace (`--trace on`) e classificar. Bug real do app no Safari e correção pequena ⇒ teste já vermelho, corrigir no app, commit próprio `fix(web): …`. Dependência do teste em comportamento do Chromium ⇒ **PARAR e levar ao Pedro** (nunca mudar o teste para passar).

- [ ] **Step 4: CI instala o WebKit**

Em `.github/workflows/ci.yml`, job `e2e`:

```yaml
      - name: navegadores do Playwright
        run: npx playwright install --with-deps chromium-headless-shell webkit
      - name: e2e (Chromium + WebKit nos fluxos críticos e leitor de QR + canário)
        run: E2E_CANARIO=1 bash scripts/e2e.sh
```
E no comentário acima do job, trocar `E2E em navegador real (Chromium 360×640)` por `E2E em navegador real (Chromium 360×640; WebKit nos 4 fluxos e no leitor de QR)`.

- [ ] **Step 5: `scripts/e2e.sh`**

Trocar o comentário `# Variáveis: ... Na 1ª vez local: npx playwright install chromium-headless-shell` para terminar em `npx playwright install chromium-headless-shell webkit`, e o `echo "== Playwright: nova venda, receber compra, ponto, cancelar venda"` por `echo "== Playwright: suíte no Chromium; fluxos críticos e leitor de QR também no WebKit"`. O canário continua igual (o filtro `venda-toques` roda nos dois projetos e tem de reprovar nos dois).

- [ ] **Step 6: README dos E2E**

Acrescentar em `apps/web/e2e/README.md` uma seção:

```markdown
## WebKit (motor do Safari)

O projeto `webkit` roda os 4 fluxos críticos e o `leitor-qr` (ver `playwright.config.ts`). Na 1ª vez:
`npx playwright install webkit`. Só WebKit: `npm run e2e -w @ailow/web -- --project=webkit`.
No Windows o WebKit do Playwright não tem `canvas.captureStream`/`navigator.mediaDevices`: o `leitor-qr` é pulado
com o motivo escrito e roda no CI (Linux). WebKit do Playwright não é o iPhone: o aceite do leitor é no aparelho.
```

- [ ] **Step 7: Commit**

```bash
git add apps/web/playwright.config.ts .github/workflows/ci.yml scripts/e2e.sh apps/web/e2e/README.md
git commit -m "test(e2e): fluxos críticos e leitor de QR também no WebKit"
```

---

### Task 5: nginx entrega o `.wasm` com o tipo certo (evidência na imagem real)

**Files:**
- Modify (só se o Step 2 reprovar): `ops/web/nginx.conf`

- [ ] **Step 1: Construir a imagem do web e subir**

```bash
docker build -f apps/web/Dockerfile -t ailow-web-leitor-qr:teste .
docker run -d --name ailow-web-leitor-qr -p 18080:8080 ailow-web-leitor-qr:teste
```

- [ ] **Step 2: Conferir o Content-Type do `.wasm`**

```bash
WASM=$(docker exec ailow-web-leitor-qr sh -c 'ls /usr/share/nginx/html/assets/ | grep "\.wasm$"')
curl -sI "http://127.0.0.1:18080/assets/${WASM}" | grep -iE "^(HTTP|content-type|cache-control)"
```
Esperado: `HTTP/1.1 200`, `Content-Type: application/wasm`, `Cache-Control: public, max-age=31536000, immutable`. Guardar a saída para o PR (critério 4).
Se o tipo vier `application/octet-stream`: escrever antes um teste que reprova (este mesmo `curl` num script `scripts/wasm-mime.sh` com `grep -q 'application/wasm'`), acrescentar no `location` de `/assets/` do `ops/web/nginx.conf` a linha `types { application/wasm wasm; }`, reconstruir e repetir. Commit `fix(ops): nginx entrega .wasm como application/wasm`.

- [ ] **Step 3: Limpar**

```bash
docker rm -f ailow-web-leitor-qr
docker image rm ailow-web-leitor-qr:teste
```

---

### Task 6: ADR 023, CHANGELOG, tamanho do app e prova completa do CI local

**Files:**
- Create: `docs/adr/023-leitor-qr-zxing-wasm.md`
- Modify: `CHANGELOG.md` (nova seção no topo)
- Modify: `CLAUDE.md` (linha "E2E" do Ambiente de desenvolvimento)

- [ ] **Step 1: ADR 023**

```markdown
# ADR 023 — Leitor de QR da venda no iPhone: ZXing em WebAssembly

- **Status:** aceito (09/12/2026).
- **Decisor:** Pedro (09/12/2026). **Tier:** B.
- **Spec:** `docs/superpowers/specs/2026-12-09-leitor-qr-iphone-design.md`.

## Contexto

A câmera da Nova venda (RF-VEN-02) lia o QR da etiqueta só com o `BarcodeDetector` nativo. O Safari do iOS não o
entrega (só atrás de flag experimental desligada, quebrada desde o iOS 18; caniuse `mdn-api_barcodedetector`,
WebKit bug 281848): no iPhone a venda caía para a busca manual. Escopo decidido: ler **só** o QR das etiquetas do Ailow.

## Decisão

1. `barcode-detector@3.2.5` (ponyfill da Barcode Detection API sobre ZXing-C++ em WebAssembly, `zxing-wasm@3.1.8`;
   MIT; release de 24/11/2026), versões exatas, usado **só** quando o leitor nativo não lê `qr_code`.
2. Carregado por `import()` dinâmico (`zxing-qr.ts`): quem tem nativo não baixa nada.
3. O `zxing_reader.wasm` (~924 KB) é servido do nosso domínio em `/assets/` (via `?url` do Vite +
   `prepareZXingModule({ locateFile })`); nunca CDN. O service worker o guarda como os demais estáticos.
4. E2E no WebKit (Playwright) para os 4 fluxos críticos e o leitor; o aceite final é no iPhone real.

## Alternativas descartadas

- **`jsQR` 1.4.0:** JS puro (~251 KB), sem WebAssembly; sem release desde 2021 (dependência abandonada num app
  tier B) e exigiria escrever a captura de quadros; mais lento em vídeo.
- **`qr-scanner` 1.4.2 (Nimiq):** usa o nativo e tem fallback próprio, mas sem release desde 2022 e impõe o
  próprio controle de câmera (reescrever o `Scanner`).
- **Não fazer nada (usar Buscar no iPhone):** recusado: ler o QR é função central da venda.

## Consequências

- +1 dependência direta de runtime (e o `zxing-wasm`); entra na SCA do CI.
- 1ª leitura no iPhone baixa ~924 KB; depois fica em cache. Sem internet na 1ª vez, a tela avisa e oferece Buscar.
- WebKit do Playwright no Windows não tem `captureStream`: o E2E do leitor no WebKit roda no CI (Linux).
```

- [ ] **Step 2: CHANGELOG**

Inserir antes de `## [1.13.0] - 2026-12-02`:

```markdown
## [1.14.0] - 2026-12-09

Leitor de QR no iPhone. Sem migração; OpenAPI sem mudança. ADR 023. Dependência nova: `barcode-detector` 3.2.5 (+ `zxing-wasm` 3.1.8).

### Vendas
- **Escanear funciona no iPhone:** sem leitor nativo (Safari), o app usa o ZXing em WebAssembly, baixado do próprio Ailow na 1ª vez e guardado no aparelho. Android continua com o leitor nativo.
- Tela do leitor mostra "Preparando a câmera…" e avisa quando o leitor não carrega (sem internet na 1ª vez), oferecendo Buscar.

### Qualidade
- E2E também no WebKit (motor do Safari) para nova venda, receber compra, ponto, cancelar venda e o leitor de QR.
```

- [ ] **Step 3: CLAUDE.md**

Na linha que começa com `- E2E (navegador real, 360×640, RNF-04):`, trocar `Na 1ª vez: \`npx playwright install chromium-headless-shell\`.` por `Na 1ª vez: \`npx playwright install chromium-headless-shell webkit\` (WebKit roda os 4 fluxos e o leitor de QR; no Windows o leitor-qr no WebKit é pulado e roda no CI).`

- [ ] **Step 4: Tamanho do app (critério 3)**

```bash
npm run build -w @ailow/web 2>&1 | tee C:/Users/pedro/AppData/Local/Temp/claude/s/495761897551/scratchpad/build-depois.txt
```
Comparar a linha `dist/assets/index-*.js` (gzip) com `build-antes.txt`: crescimento ≤ 1 KB gzip. Conferir que existem um chunk separado com o ZXing e o `zxing_reader-*.wasm`. Se o chunk de entrada crescer mais que 1 KB, **parar e relatar** (algo importou o ZXing estaticamente).

- [ ] **Step 5: verify + prova do CI local (L-0025)**

Parar os servidores de dev e liberar as portas (L-0012). Depois:

```bash
npm run verify
E2E_CANARIO=1 bash scripts/e2e.sh
```
Esperado: `verify` verde; e2e com a suíte no Chromium verde, os 4 fluxos no WebKit verdes, `leitor-qr` no WebKit pulado (Windows) e `canário ok`.

- [ ] **Step 6: check do harness e commit**

```bash
git add docs/adr/023-leitor-qr-zxing-wasm.md CHANGELOG.md CLAUDE.md
git commit -m "docs: ADR 023 (leitor de QR com ZXing) e CHANGELOG 1.14.0"
```

---

### Depois das tasks (fora do plano, decisão do Pedro)

- Push do branch, PR com o template (critérios + evidências: saída do `curl -I`, números do build, resultado do e2e), CI. Só com pedido.
- Deploy: só a pedido; disparar o workflow e parar no Approve (L-0027).
- Aceite final: Nova venda › Escanear no **iPhone real** (Safari e app instalado na Tela de Início).
