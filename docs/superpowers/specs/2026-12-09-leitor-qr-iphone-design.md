# Leitor de QR da venda no iPhone (Safari/WebKit) — design

- **Data:** 2026-12-09 · **Tier:** B · **Tipo:** feature de UI + dependência nova + E2E em WebKit
- **Regras:** TEST-* (test-first, E2E), CODE-*, ARQ/ADR (dependência nova), CI-*, SEC (SCA da dependência), UXM-*, IA-05 (lib verificada na doc oficial)
- **Checklist:** `harness/checklists/nova-feature.md`
- **Decisões do Pedro (2026-12-09):** ler **só o QR das etiquetas do Ailow** (não EAN de fábrica); biblioteca `barcode-detector` (ZXing em WebAssembly) servida do nosso domínio; WebKit no E2E só para os 4 fluxos críticos + o leitor de QR.

## Problema

O 1º cliente que vai usar o app no iPhone (implantação em 2026-12-09) não consegue ler o QR da etiqueta na Nova venda: o `Scanner.tsx` depende do `BarcodeDetector` nativo, que o Safari do iOS não entrega (só atrás de flag experimental desligada, quebrada desde o iOS 18 — caniuse `mdn-api_barcodedetector`, WebKit bug 281848). Hoje a tela mostra "Este aparelho não lê QR pela câmera. Use Buscar" e a venda cai para a busca manual. Além disso, nenhum E2E roda no motor do Safari: diferenças do WebKit só aparecem no aparelho do cliente.

## Fora do escopo

- Ler EAN/código de barras de fábrica.
- Rodar a suíte E2E inteira em WebKit (ampliação futura, arquivo a arquivo).
- Vibração ao toque no iPhone (dispensável; `haptico.ts` já degrada sem erro), etiquetas PDF e impressão do comprovante (aceitos como estão).

## Parte 1 — leitor

### Unidade nova: `apps/web/src/telas/vendas/detector-qr.ts`

`criarDetectorQr(): Promise<DetectorDeCodigo>` (mesma interface `detect(fonte) → [{ rawValue }]` que o `Scanner` já usa). Escolha:

1. **Nativo** quando `globalThis.BarcodeDetector` existe **e** `await BarcodeDetector.getSupportedFormats()` inclui `qr_code`.
2. **ZXing** em qualquer outro caso: `import()` dinâmico de `barcode-detector/ponyfill` (chunk separado; quem tem nativo nunca baixa), `prepareZXingModule({ overrides: { locateFile } })` apontando o `zxing_reader.wasm` para a URL que o Vite gera em `/assets/` (com hash). Nunca CDN externo. Formato: `['qr_code']`.

O `Scanner.tsx` só troca `detectorNativo()` (síncrono) por `await criarDetectorQr()`. O laço de leitura não muda (espera cada `detect` antes do próximo quadro; não ponho limite de quadros por segundo).

### Estados e mensagens (UXM-*)

| Situação | Tela |
|---|---|
| Leitor carregando (1ª vez no iPhone) | "Preparando a câmera…" |
| Falha ao carregar o ZXing/.wasm | "Não consegui carregar o leitor de QR. Confira a internet ou use Buscar." |
| Câmera negada / falha no `getUserMedia` | mensagem atual ("Não consegui abrir a câmera. Libere o acesso ou use Buscar.") |
| Sem `navigator.mediaDevices` (página sem HTTPS) | "Este aparelho não abre a câmera aqui. Use Buscar e digite o código." |

`<video>` mantém `muted` + `playsInline` (exigência do iOS).

### Infra

- **Service worker:** o `.wasm` cai em `/assets/` ⇒ cache-first como os demais estáticos; depois do 1º uso abre sem rede. `sw.js` não muda.
- **nginx** (`nginxinc/nginx-unprivileged:1.31.7-alpine3.24`): conferir na imagem que `.wasm` sai com `Content-Type: application/wasm`; se não sair, mapear no `ops/web/nginx.conf`.
- **Dependência:** `barcode-detector@3.2.5` (versão exata; traz `zxing-wasm@3.1.8`; MIT). Custo: `zxing_reader.wasm` ≈ 924 KB, só para quem não tem leitor nativo, uma vez.
- **ADR 023** registrando as alternativas: `barcode-detector`/ZXing (escolhida: mantida, nov/2026, mesma API do nativo), `jsQR` 1.4.0 (sem release desde 2021, JS puro ~251 KB, captura de quadros própria), `qr-scanner` 1.4.2 (sem release desde 2022, impõe o próprio controle de câmera).

## Parte 2 — testes, WebKit e entrega

### Unitários (Vitest, vermelhos antes do código)

- `detector-qr.test.ts` — escolha: nativo com `qr_code` ⇒ nativo; nativo sem `qr_code` ⇒ ZXing; sem nativo ⇒ ZXing (o carregador do ZXing é injetável para o teste de escolha não baixar wasm).
- Leitura real: QR gerado pelo **mesmo `lib/qr.ts` das etiquetas** para um código de teste, decodificado pelo ZXing no Node, devolve exatamente o código. (Formato de imagem aceito pelo `zxing-wasm` no Node: confirmar no 1º passo do plano.)

### E2E `apps/web/e2e/leitor-qr.e2e.ts` (Chromium e WebKit)

- Câmera falsa: `addInitScript` troca `navigator.mediaDevices.getUserMedia` por um stream de `canvas.captureStream()` desenhando o QR (matriz gerada pelo `lib/qr.ts`) de uma peça **criada pelo próprio teste com nome único** (L-0025).
- Caso feliz: Nova venda → câmera → a peça entra no carrinho (≤ 10 s).
- No WebKit, exige que o `.wasm` foi baixado **do nosso domínio** e que **nenhuma** requisição saiu para outra origem.
- Canário (L-0006): com o `.wasm` bloqueado (`page.route`), aparece a mensagem de falha do leitor e a tela não trava ("Voltar ao carrinho" funciona).
- **1º passo do plano = prova de viabilidade** da câmera falsa no WebKit do Playwright. Se não funcionar: **parar e levar as opções ao Pedro**.

### Playwright e CI

- `playwright.config.ts` com 2 projetos, ambos 360×640 e `pt-BR` (RNF-05; sem perfil "iPhone", que mudaria o viewport):
  - `chromium`: tudo, como hoje;
  - `webkit`: `venda-toques`, `receber-compra`, `ponto`, `cancelar-venda`, `leitor-qr`.
- Job `e2e` do CI instala `chromium-headless-shell webkit` com `--with-deps`; reportar o tempo a mais.
- Fluxo crítico que falhar no WebKit: problema real do Safari ⇒ corrigir aqui se for pequeno; dependência do teste em comportamento do Chromium ⇒ **levar ao Pedro**, nunca alterar o teste para passar.

### Critérios de aceite (mensuráveis)

1. `leitor-qr` verde em Chromium e WebKit; peça no carrinho em ≤ 10 s.
2. 4 fluxos críticos + canário verdes nos dois motores, no CI.
3. Chunk de entrada do app cresce no máximo +1 KB gzip (build antes × depois); ZXing só no chunk dinâmico + `.wasm`.
4. `curl -I` do `.wasm` contra a imagem do web ⇒ `Content-Type: application/wasm` (evidência no PR).
5. Nenhuma requisição a outra origem durante o E2E do leitor.
6. `npm run verify` verde; ADR 023; CHANGELOG `1.14.0` (minor).
7. **Teste manual no iPhone real** antes de afirmar "funciona no iPhone" (o WebKit do CI é o motor, não o aparelho).

### Entrega

Worktree `D:\apps\_wt-leitor-qr`, branch `feat/leitor-qr-iphone` (sem upstream na `main`, L-0056), PR com template. Deploy só a pedido: disparar o workflow e parar no Approve (L-0027). Até lá, o cliente usa **Buscar**.
