import { useMemo, useState } from 'react';
import { Button, SimpleGrid, Stack, Text } from '@mantine/core';
import type { RelatorioCompras as Dados } from '@ailow/shared';
import type { Api } from '../../api/endpoints';
import { EstadoVazio, Valor } from '../../componentes';
import { deslocarPeriodo, hojeEmSaoPaulo, rotuloDoPeriodo } from '../../lib/datas';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { CartaoPedido, dia } from './CartaoPedido';
import { FichaPedido } from './FichaPedido';

/**
 * RF-COM-05: compras do mês, por fornecedor. S34 · D10, D14, D-G5: também os pedidos enviados (A receber) e,
 * ao tocar num pedido, a mesma ficha da lista de Pedidos. Totais: recebidos à parte dos a receber.
 */
export function RelatorioCompras(props: { api: Api }) {
  const hoje = useMemo(() => hojeEmSaoPaulo(), []);
  const [data, setData] = useState(`${hoje.slice(0, 7)}-01`);
  const [aberto, setAberto] = useState<string | null>(null);
  const [rodada, setRodada] = useState(0);
  const proximo = deslocarPeriodo('mes', data, 1);
  const noFuturo = proximo.slice(0, 7) > hoje.slice(0, 7);

  if (aberto) {
    return (
      <FichaPedido
        api={props.api}
        key={`${aberto}-${rodada}`}
        id={aberto}
        rotuloVoltar="Voltar ao relatório"
        aoVoltar={() => setAberto(null)}
        // Enviar/receber dentro da ficha: recarrega a ficha; o relatório recarrega ao voltar (Conteudo remonta).
        aoMudar={() => setRodada((r) => r + 1)}
      />
    );
  }

  return (
    <Stack gap="md">
      <SimpleGrid cols={2} spacing="xs">
        <Button h={48} variant="default" onClick={() => setData(deslocarPeriodo('mes', data, -1))}>
          Anterior
        </Button>
        <Button h={48} variant="default" disabled={noFuturo} onClick={() => setData(proximo)}>
          Próximo
        </Button>
      </SimpleGrid>
      <Text fw={650}>{rotuloDoPeriodo('mes', data)}</Text>
      <Conteudo key={`${data}-${rodada}`} api={props.api} data={data} aoAbrir={setAberto} />
    </Stack>
  );
}

function Conteudo(props: { api: Api; data: string; aoAbrir: (id: string) => void }) {
  const { carga, tentarDeNovo } = useCarregar(() => props.api.relatorioCompras(props.data));
  if (carga.fase === 'carregando') return <Carregando linhas={3} />;
  if (carga.fase === 'erro') return <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />;
  return <Numeros dados={carga.dados} aoAbrir={props.aoAbrir} />;
}

function Numeros(props: { dados: Dados; aoAbrir: (id: string) => void }) {
  const d = props.dados;
  if (d.pedidos_lista.length === 0) {
    return <EstadoVazio titulo="Nenhuma compra neste mês" texto="Quando um pedido for enviado ou recebido, ele aparece aqui." />;
  }
  return (
    <Stack gap="sm">
      <Text fz="xl" fw={700} data-relatorio-recebido>
        {d.pedidos} {d.pedidos === 1 ? 'pedido recebido' : 'pedidos recebidos'} · <Valor centavos={d.total_centavos} destaque />
      </Text>
      {d.a_receber.pedidos > 0 && (
        <Text fw={600} c="dimmed" data-relatorio-a-receber>
          A receber: {d.a_receber.pedidos} {d.a_receber.pedidos === 1 ? 'pedido' : 'pedidos'} ·{' '}
          <Valor centavos={d.a_receber.total_centavos} />
        </Text>
      )}
      {d.por_fornecedor.map((f) => (
        <Stack key={f.fornecedor_id} gap={2} className="ailow-bloco" p="md">
          <Text fw={650}>{f.nome}</Text>
          <Text size="sm" c="dimmed">
            {f.pedidos} {f.pedidos === 1 ? 'pedido' : 'pedidos'} · <Valor centavos={f.total_centavos} />
          </Text>
        </Stack>
      ))}
      <Text fw={650} mt="xs">
        Pedidos do mês
      </Text>
      {d.pedidos_lista.map((p) => (
        <CartaoPedido
          key={p.id}
          p={p}
          aoAbrir={props.aoAbrir}
          rotuloStatus={p.status === 'enviado' ? 'A receber' : undefined}
          dataTexto={
            p.status === 'recebido' && p.recebido_em
              ? `Recebido em ${dia(p.recebido_em)}`
              : p.enviado_em
                ? `Enviado em ${dia(p.enviado_em)}`
                : undefined
          }
        />
      ))}
    </Stack>
  );
}
