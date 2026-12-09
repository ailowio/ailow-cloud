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

  it('usa o ZXing quando o nativo lança ao listar os formatos (síncrono)', async () => {
    const nativo = class {
      static getSupportedFormats = () => {
        throw new Error('sync');
      };
    } as unknown as ConstrutorNativo;
    expect(await quemLe(fontes(nativo))).toBe('zxing');
  });

  it('usa o ZXing quando não há leitor nativo (Safari do iPhone)', async () => {
    expect(await quemLe(fontes(undefined))).toBe('zxing');
  });

  it('propaga a falha quando o ZXing não carrega (o Scanner mostra a mensagem)', async () => {
    const f: FontesDoDetector = { nativo: () => undefined, carregarZxing: () => Promise.reject(new Error('wasm')) };
    await expect(criarDetectorQr(f)).rejects.toThrow('wasm');
  });
});
