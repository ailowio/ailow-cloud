import { Badge } from '@mantine/core';
import type { StatusPedido } from '@ailow/shared';
import { ROTULO_STATUS } from './rotulos';

// Fundo claro + texto escuro no tema claro e o inverso no escuro: contraste AA nos 2 temas (medido no E2E da S33).
const COR: Record<StatusPedido, string> = {
  rascunho: 'gray',
  enviado: 'blue',
  recebido: 'green',
};

/** S33 · D8: selo de status do pedido (Rascunho, Enviado, Recebido). `rotulo` troca o texto (S34: "A receber"). */
export function SeloStatusPedido({ status, rotulo }: { status: StatusPedido; rotulo?: string }) {
  const cor = COR[status];
  return (
    <Badge
      size="lg"
      variant="filled"
      data-selo-status={status}
      style={{
        flexShrink: 0,
        backgroundColor: `light-dark(var(--mantine-color-${cor}-1), var(--mantine-color-${cor}-9))`,
        color: `light-dark(var(--mantine-color-${cor}-9), var(--mantine-color-${cor}-1))`,
      }}
    >
      {rotulo ?? ROTULO_STATUS[status]}
    </Badge>
  );
}
