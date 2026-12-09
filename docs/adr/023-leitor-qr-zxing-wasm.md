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
3. O `zxing_reader.wasm` (~946 kB (924 KiB; 415 kB com gzip)) é servido do nosso domínio em `/assets/` (via `?url` do Vite +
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
- 1ª leitura no iPhone baixa ~946 kB (924 KiB; 415 kB com gzip); depois fica em cache. Sem internet na 1ª vez, a tela avisa e oferece Buscar.
- WebKit do Playwright no Windows não tem `captureStream`: o E2E do leitor no WebKit roda no CI (Linux).
- Se um dia o app ganhar CSP, o `script-src` precisa de `'wasm-unsafe-eval'` para o ZXing; hoje o nginx não envia CSP.
