import { Group, Stack, Text, UnstyledButton } from '@mantine/core';
import type { Api } from '../../api/endpoints';
import { Valor } from '../../componentes';
import { formatarData, hojeEmSaoPaulo } from '../../lib/datas';
import { SeloStatusPedido } from './SeloStatusPedido';
import { ROTULO_STATUS } from './rotulos';

// itens_linhas/itens_pecas são aditivos da API (S33); o tipo do cliente (api/endpoints.ts, fora do módulo) ainda não os lista.
export type PedidoDaLista = Awaited<ReturnType<Api['pedidosCompra']>>['pedidos'][number] & {
  itens_linhas?: number;
  itens_pecas?: number;
};

export const quebra = { overflowWrap: 'anywhere' } as const;
export const dia = (iso: string) => formatarData(hojeEmSaoPaulo(new Date(iso)));
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * S33 · D8: card do pedido (nº em destaque, fornecedor, data, itens, total e selo de status).
 * S34: o relatório reaproveita o card com `rotuloStatus` ("A receber") e `dataTexto` (ex.: "Recebido em 11/11/2026").
 */
export function CartaoPedido(props: {
  p: PedidoDaLista;
  aoAbrir: (id: string) => void;
  rotuloStatus?: string;
  dataTexto?: string;
}) {
  const { p, aoAbrir } = props;
  const itens =
    p.itens_linhas !== undefined && p.itens_pecas !== undefined
      ? `${plural(p.itens_linhas, 'item', 'itens')} · ${plural(p.itens_pecas, 'peça', 'peças')}`
      : null;
  return (
    <UnstyledButton
      className="ailow-bloco"
      data-pedido
      mih={72}
      p="md"
      w="100%"
      // O nome acessível mantém "Pedido N · " (quem navega por leitor de tela e os testes de fluxo procuram assim).
      aria-label={`Pedido ${p.numero} · ${props.rotuloStatus ?? ROTULO_STATUS[p.status]} · ${p.fornecedor_nome}`}
      onClick={() => aoAbrir(p.id)}
    >
      <Stack gap={6}>
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
          <Text fw={700} fz="xl" data-pedido-numero>
            Pedido {p.numero}
          </Text>
          <SeloStatusPedido status={p.status} rotulo={props.rotuloStatus} />
        </Group>
        <Text fw={600} data-pedido-fornecedor style={quebra}>
          {p.fornecedor_nome}
        </Text>
        <Group justify="space-between" align="flex-end" wrap="nowrap" gap="sm">
          <Text size="sm" c="dimmed" data-pedido-itens style={quebra}>
            {props.dataTexto ?? dia(p.criado_em)}
            {itens ? ` · ${itens}` : ''}
          </Text>
          <Text fw={700} fz="lg" data-pedido-total style={{ flexShrink: 0 }}>
            <Valor centavos={p.total_centavos} />
          </Text>
        </Group>
      </Stack>
    </UnstyledButton>
  );
}
