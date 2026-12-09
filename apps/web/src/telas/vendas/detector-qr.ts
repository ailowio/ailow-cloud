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
    // Promise.resolve().then: um getSupportedFormats que lança de forma síncrona também cai no .catch.
    const formatos = await Promise.resolve()
      .then(() => Nativo.getSupportedFormats?.() ?? [])
      .catch(() => [] as readonly string[]);
    if (formatos.includes('qr_code')) return new Nativo({ formats: ['qr_code'] });
  }
  return fontes.carregarZxing();
}
