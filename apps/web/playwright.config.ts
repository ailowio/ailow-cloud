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
