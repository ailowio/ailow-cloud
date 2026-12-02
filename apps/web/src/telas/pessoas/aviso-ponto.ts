import { useCallback, useEffect, useState } from 'react';
import type { HorarioComercial, Marca } from '@ailow/shared';
import { avisoDePonto, diaDoPonto, type AvisoDePonto } from '@ailow/shared/puro';
import type { Api } from '../../api/endpoints';

// S27 (F2/F3, D-G8): aviso "bata seu ponto" no ícone de Pessoas e na tela de Pessoas.
// Dados: horário da empresa (GET /empresa/horario-comercial) + a última batida do próprio usuário (GET /pontos/estado,
// só as marcas ativas). A regra é a função pura `avisoDePonto`; aqui só se busca, se reavalia e se avisa quem escuta.

const EVENTO_PONTO_BATIDO = 'ailow:ponto-batido';
const UM_MINUTO_MS = 60_000;

/** Quem bate o ponto chama isto: o aviso (no ícone e na tela) é recalculado na hora. */
export function avisarPontoBatido(): void {
  window.dispatchEvent(new Event(EVENTO_PONTO_BATIDO));
}

export const TEXTO_DO_AVISO: Record<Exclude<AvisoDePonto, 'nenhum'>, string> = {
  bater_entrada: 'Bata seu ponto de entrada',
  marcar_saida: 'Lembre de marcar a saída',
};

/** Rótulo acessível do ícone de Pessoas quando há aviso (ex.: "Pessoas — bata seu ponto de entrada"). */
export function rotuloDoIconeComAviso(aviso: Exclude<AvisoDePonto, 'nenhum'>): string {
  const texto = TEXTO_DO_AVISO[aviso];
  return `Pessoas — ${texto.charAt(0).toLowerCase()}${texto.slice(1)}`;
}

interface Dados {
  horario: HorarioComercial['dias'];
  ultima: Marca | null;
}

/**
 * Aviso de ponto do usuário logado. Busca ao abrir, ao voltar o foco/visibilidade e após bater o ponto;
 * reavalia a cada minuto com o relógio do aparelho. Se a busca falhar, não avisa (nunca atrapalha a tela).
 */
export function useAvisoDePonto(api: Api | undefined): AvisoDePonto {
  const [dados, setDados] = useState<Dados | null>(null);
  const [agora, setAgora] = useState(() => new Date());

  const buscar = useCallback(async () => {
    if (!api) return;
    try {
      const [horario, estado] = await Promise.all([api.horarioComercial(), api.estadoDoPonto()]);
      setDados({ horario: horario.dias, ultima: estado.ultima });
      setAgora(new Date());
    } catch {
      setDados(null);
    }
  }, [api]);

  useEffect(() => {
    void buscar();
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') void buscar();
    };
    const relogio = window.setInterval(() => setAgora(new Date()), UM_MINUTO_MS);
    window.addEventListener(EVENTO_PONTO_BATIDO, aoVoltar);
    window.addEventListener('focus', aoVoltar);
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      window.clearInterval(relogio);
      window.removeEventListener(EVENTO_PONTO_BATIDO, aoVoltar);
      window.removeEventListener('focus', aoVoltar);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [buscar]);

  if (!dados) return 'nenhum';
  const { ultima } = dados;
  const hoje = diaDoPonto(agora.toISOString());
  const eDeHoje = ultima !== null && diaDoPonto(ultima.registrado_em) === hoje;
  return avisoDePonto({
    horario: dados.horario,
    pontosDeHoje: ultima && eDeHoje ? [ultima] : [],
    agora,
    emAbertoDeOutroDia: ultima !== null && !eDeHoje && ultima.tipo === 'entrada',
  });
}
