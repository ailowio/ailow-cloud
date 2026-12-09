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
