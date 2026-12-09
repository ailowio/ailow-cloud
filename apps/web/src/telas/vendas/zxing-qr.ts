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
