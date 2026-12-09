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
  matriz?.forEach((linha, y) => {
    linha.forEach((escuro, x) => {
      if (!escuro) return;
      for (let dy = 0; dy < ESCALA; dy += 1)
        for (let dx = 0; dx < ESCALA; dx += 1) {
          const i = (((y + BORDA_QR) * ESCALA + dy) * lado + (x + BORDA_QR) * ESCALA + dx) * 4;
          data[i] = 0;
          data[i + 1] = 0;
          data[i + 2] = 0;
        }
    });
  });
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
