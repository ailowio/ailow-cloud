import { useState } from 'react';
import { Box, Button, Group, Stack, Text } from '@mantine/core';
import type { StatusPedido } from '@ailow/shared';
import { linkPedidoWhatsApp, mascararCelular, textoDoPedido } from '@ailow/shared/puro';
import type { Api } from '../../api/endpoints';
import { Valor } from '../../componentes';
import { hojeEmSaoPaulo } from '../../lib/datas';
import { useAcao } from '../config/comum';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { dia, quebra } from './CartaoPedido';
import { ReceberPedido } from './ReceberPedido';
import { SeloStatusPedido } from './SeloStatusPedido';
import { formatarCnpj } from './formato-cnpj';
import { mensagemCompras } from './rotulos';

/**
 * Ficha do pedido (S33 · D7): itens completos, totais e ações do status. Usada em Pedidos e, a partir da S34,
 * também no Relatório de compras (`rotuloVoltar` troca o texto do botão de volta).
 */
export function FichaPedido(props: {
  api: Api;
  id: string;
  aoVoltar: () => void;
  aoMudar: () => void;
  rotuloVoltar?: string;
}) {
  const { carga, tentarDeNovo } = useCarregar(() => props.api.pedidoCompra(props.id));
  const { pendente, rodar } = useAcao(mensagemCompras);
  const [receber, setReceber] = useState(false);

  if (carga.fase === 'carregando') return <Carregando linhas={3} />;
  if (carga.fase === 'erro') return <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />;
  const ped = carga.dados;

  async function enviar() {
    let url: string | null = null;
    const ok = await rodar(async () => {
      const r = await props.api.enviarPedidoCompra(props.id);
      url = r.whatsapp_url;
    }, 'Pedido marcado como enviado');
    if (ok && url) {
      window.open(url, '_blank', 'noopener,noreferrer');
      props.aoMudar();
    }
  }

  function reabrirWhatsApp() {
    const texto = textoDoPedido({
      numero: ped.numero,
      // Dia do envio no fuso da loja; o nome da loja só vem na 1ª vez (a ficha do pedido não o traz).
      data: hojeEmSaoPaulo(new Date(ped.enviado_em ?? ped.criado_em)),
      itens: ped.itens.map((i) => ({
        codigo: i.codigo,
        nome: i.nome,
        cor: i.cor,
        tamanho: i.tamanho,
        quantidade: i.quantidade,
        custoUnitarioCentavos: i.custo_unitario_centavos,
      })),
    });
    window.open(linkPedidoWhatsApp(ped.fornecedor.whatsapp, texto), '_blank', 'noopener,noreferrer');
  }

  return (
    <Stack gap="md">
      <Button h={48} variant="default" onClick={props.aoVoltar}>
        {props.rotuloVoltar ?? 'Voltar aos pedidos'}
      </Button>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Text fw={700} fz="xl" data-ficha-pedido={ped.numero}>
          Pedido {ped.numero}
        </Text>
        <SeloStatusPedido status={ped.status as StatusPedido} />
      </Group>
      <Stack gap={2}>
        <Text fw={600} style={quebra}>
          {ped.fornecedor.nome}
        </Text>
        <Text c="dimmed" fz="sm" style={quebra}>
          {mascararCelular(ped.fornecedor.whatsapp)}
          {ped.fornecedor.cnpj ? ` · CNPJ ${formatarCnpj(ped.fornecedor.cnpj)}` : ''}
        </Text>
        <Text c="dimmed" fz="sm">
          Criado em {dia(ped.criado_em)}
          {ped.enviado_em ? ` · enviado em ${dia(ped.enviado_em)}` : ''}
          {ped.recebido_em ? ` · recebido em ${dia(ped.recebido_em)}` : ''}
        </Text>
      </Stack>

      <Box className="ailow-cartao" data-itens-pedido="">
        {ped.itens.map((i) => (
          <Box key={i.sku_id} p="sm" style={{ borderBottom: '1px solid var(--ailow-borda)' }} data-item-pedido={i.codigo}>
            <Text fw={600} style={quebra}>
              {i.nome}
            </Text>
            <Text c="dimmed" fz="sm" style={quebra}>
              {i.cor} · {i.tamanho} · {i.codigo}
            </Text>
            <Text fz="sm" style={quebra}>
              {i.quantidade} × <Valor centavos={i.custo_unitario_centavos} />
            </Text>
            <Text fz="sm" fw={600}>
              Subtotal <Valor centavos={i.custo_unitario_centavos * i.quantidade} />
            </Text>
          </Box>
        ))}
      </Box>
      <Text fz="xl" fw={700} data-total-pedido="">
        Total <Valor centavos={ped.total_centavos} destaque />
      </Text>
      {ped.status === 'rascunho' && (
        <Button h={48} loading={pendente} disabled={pendente} onClick={() => void enviar()}>
          Enviar pelo WhatsApp
        </Button>
      )}
      {ped.status === 'enviado' && !receber && (
        <>
          <Button h={48} variant="default" onClick={reabrirWhatsApp}>
            Abrir WhatsApp de novo
          </Button>
          <Button h={48} onClick={() => setReceber(true)}>
            Receber pedido
          </Button>
        </>
      )}
      {ped.status === 'enviado' && receber && (
        <ReceberPedido
          totalCentavos={ped.total_centavos}
          pendente={pendente}
          aoCancelar={() => setReceber(false)}
          aoConfirmar={async (parcelas) => {
            const n = parcelas.length;
            const ok = await rodar(
              () => props.api.receberPedidoCompra(props.id, { parcelas }),
              `Pedido recebido · ${n} ${n === 1 ? 'conta' : 'contas'} a pagar no Financeiro`,
            );
            if (ok) {
              setReceber(false);
              props.aoMudar();
            }
            return ok;
          }}
        />
      )}
    </Stack>
  );
}
