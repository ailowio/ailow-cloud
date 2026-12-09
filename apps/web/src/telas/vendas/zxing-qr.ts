import { BarcodeDetector, prepareZXingModule, purgeZXingModule } from 'barcode-detector/ponyfill';
import urlDoWasm from 'zxing-wasm/reader/zxing_reader.wasm?url';
import type { DetectorDeCodigo } from './detector-qr';

/**
 * ZXing em WebAssembly para aparelho sem leitor nativo de QR (Safari do iPhone). O .wasm sai do NOSSO domínio
 * (`/assets/`, com hash, guardado pelo service worker), nunca de CDN. `fireImmediately` carrega já: se falhar
 * (sem internet na 1ª vez), a promessa rejeita e o Scanner avisa, em vez de a leitura falhar calada a cada quadro.
 */
export async function carregarDetectorZxing(): Promise<DetectorDeCodigo> {
  try {
    await prepareZXingModule({
      overrides: {
        locateFile: (caminho: string, prefixo: string) => (caminho.endsWith('.wasm') ? urlDoWasm : prefixo + caminho),
      },
      fireImmediately: true,
    });
  } catch (erro) {
    // O ZXing guarda a promessa do 1º carregamento: sem limpar, a promessa rejeitada seria reaproveitada até recarregar a página.
    purgeZXingModule();
    throw erro;
  }
  return new BarcodeDetector({ formats: ['qr_code'] });
}
