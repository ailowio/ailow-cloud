import { useMemo, useState } from 'react';
import { Box, Button, Group, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { IconPlus, IconSearch } from '@tabler/icons-react';
import { useNavigate } from 'react-router';
import { useSairDoAssistente, useVoltar } from '../../componentes/navegacao';
import type { StatusPedido } from '@ailow/shared';
import { linkPedidoWhatsApp, mascararCelular, textoDoPedido } from '@ailow/shared/puro';
import type { Api } from '../../api/endpoints';
import { EstadoVazio, Valor } from '../../componentes';
import { Paginacao, usePaginacao } from '../../componentes/Paginacao';
import { filtrarPorBusca } from '../../lib/busca';
import { formatarData, hojeEmSaoPaulo } from '../../lib/datas';
import { ITENS_POR_PAGINA, camposDoPedido } from '../../lib/campos-busca-listas';
import { useTextoComEspera } from '../../lib/useBuscaNoServidor';
import { useAcao } from '../config/comum';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { NovoPedido } from './NovoPedido';
import { ReceberPedido } from './ReceberPedido';
import { SeloStatusPedido } from './SeloStatusPedido';
import { formatarCnpj } from './formato-cnpj';
import { ROTULO_STATUS, mensagemCompras } from './rotulos';

// itens_linhas/itens_pecas são aditivos da API (S33); o tipo do cliente (api/endpoints.ts, fora do módulo) ainda não os lista.
type PedidoDaLista = Awaited<ReturnType<Api['pedidosCompra']>>['pedidos'][number] & {
  itens_linhas?: number;
  itens_pecas?: number;
};
const SEM_PEDIDOS: PedidoDaLista[] = [];

/**
 * RF-COM-02…04: lista, novo rascunho, enviar pelo WhatsApp e receber com parcelas.
 * Rotas: /compras/pedidos (lista), /compras/pedidos/novo, /compras/pedidos/<id> (ficha); `sub` é o trecho depois de pedidos.
 */
export function Pedidos(props: { api: Api; sub?: string }) {
  const navigate = useNavigate();
  const sair = useSairDoAssistente('/compras/pedidos');
  const voltarUm = useVoltar('/compras/pedidos');
  const [rodada, setRodada] = useState(0);

  if (props.sub === 'novo') {
    return (
      <NovoPedido
        api={props.api}
        aoCancelar={() => sair()}
        aoCriar={(id) => {
          setRodada((r) => r + 1);
          sair(`/compras/pedidos/${id}`);
        }}
      />
    );
  }

  if (props.sub) {
    return (
      <FichaPedido
        key={`${props.sub}-${rodada}`}
        api={props.api}
        id={props.sub}
        aoVoltar={voltarUm}
        aoMudar={() => setRodada((r) => r + 1)}
      />
    );
  }

  return (
    <Lista
      key={rodada}
      api={props.api}
      aoNovo={() => navigate('/compras/pedidos/novo')}
      aoAbrir={(id) => navigate(`/compras/pedidos/${id}`)}
    />
  );
}

function Lista(props: { api: Api; aoNovo: () => void; aoAbrir: (id: string) => void }) {
  const { carga, tentarDeNovo } = useCarregar(() => props.api.pedidosCompra());
  const [texto, setTexto] = useState('');
  const busca = useTextoComEspera(texto);
  // A API entrega todos os pedidos (sem corte): busca ampla e paginação no cliente.
  const todos = carga.fase === 'pronto' ? carga.dados.pedidos : SEM_PEDIDOS;
  const filtrados = useMemo(
    () => filtrarPorBusca(todos, busca, (p) => camposDoPedido(p, ROTULO_STATUS[p.status])),
    [todos, busca],
  );
  const pag = usePaginacao(filtrados, ITENS_POR_PAGINA);
  return (
    <Stack gap="md">
      <Button h={48} leftSection={<IconPlus aria-hidden />} onClick={props.aoNovo}>
        Novo pedido
      </Button>
      <TextInput
        size="lg"
        aria-label="Buscar pedido"
        placeholder="Número, fornecedor, status ou valor"
        leftSection={<IconSearch aria-hidden />}
        autoComplete="off"
        maxLength={80}
        value={texto}
        onChange={(e) => setTexto(e.currentTarget.value)}
      />
      {carga.fase === 'carregando' && <Carregando linhas={3} />}
      {carga.fase === 'erro' && <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />}
      {carga.fase === 'pronto' && todos.length === 0 && (
        <EstadoVazio titulo="Nenhum pedido" texto="Monte um rascunho, envie pelo WhatsApp e receba as peças." />
      )}
      {carga.fase === 'pronto' && todos.length > 0 && filtrados.length === 0 && (
        <EstadoVazio titulo="Nenhum pedido encontrado" texto="Tente o número, parte do nome do fornecedor, o status ou o valor." />
      )}
      {pag.itens.map((p) => (
        <CartaoPedido key={p.id} p={p} aoAbrir={props.aoAbrir} />
      ))}
      <Paginacao pagina={pag.pagina} totalPaginas={pag.totalPaginas} aoMudar={pag.irPara} />
    </Stack>
  );
}

const quebra = { overflowWrap: 'anywhere' } as const;
const dia = (iso: string) => formatarData(hojeEmSaoPaulo(new Date(iso)));
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** S33 · D8: card do pedido (nº em destaque, fornecedor, data, itens, total e selo de status). */
function CartaoPedido({ p, aoAbrir }: { p: PedidoDaLista; aoAbrir: (id: string) => void }) {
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
      aria-label={`Pedido ${p.numero} · ${ROTULO_STATUS[p.status]} · ${p.fornecedor_nome}`}
      onClick={() => aoAbrir(p.id)}
    >
      <Stack gap={6}>
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
          <Text fw={700} fz="xl" data-pedido-numero>
            Pedido {p.numero}
          </Text>
          <SeloStatusPedido status={p.status} />
        </Group>
        <Text fw={600} data-pedido-fornecedor style={quebra}>
          {p.fornecedor_nome}
        </Text>
        <Group justify="space-between" align="flex-end" wrap="nowrap" gap="sm">
          <Text size="sm" c="dimmed" data-pedido-itens style={quebra}>
            {dia(p.criado_em)}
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

function FichaPedido(props: { api: Api; id: string; aoVoltar: () => void; aoMudar: () => void }) {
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
        Voltar aos pedidos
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
