import { useMemo, useState } from 'react';
import { Button, Stack, TextInput } from '@mantine/core';
import { IconPlus, IconSearch } from '@tabler/icons-react';
import { useNavigate } from 'react-router';
import { useSairDoAssistente, useVoltar } from '../../componentes/navegacao';
import type { Api } from '../../api/endpoints';
import { EstadoVazio } from '../../componentes';
import { Paginacao, usePaginacao } from '../../componentes/Paginacao';
import { filtrarPorBusca } from '../../lib/busca';
import { ITENS_POR_PAGINA, camposDoPedido } from '../../lib/campos-busca-listas';
import { useTextoComEspera } from '../../lib/useBuscaNoServidor';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { CartaoPedido, type PedidoDaLista } from './CartaoPedido';
import { FichaPedido } from './FichaPedido';
import { NovoPedido } from './NovoPedido';
import { ROTULO_STATUS } from './rotulos';

const SEM_PEDIDOS: PedidoDaLista[] = [];

/**
 * RF-COM-02…04: lista, novo rascunho, enviar pelo WhatsApp e receber com parcelas.
 * Rotas: /compras/pedidos (lista), /compras/pedidos/novo, /compras/pedidos/<id> (ficha); `sub` é o trecho depois de pedidos.
 */
export function Pedidos(props: {
  api: Api;
  sub?: string;
  /** S28 · D1: do Novo pedido sem fornecedor ao cadastro de fornecedor e de volta. */
  aoCadastrarFornecedor: () => void;
  fornecedorNovoId: string | null;
  aoUsarFornecedorNovo: () => void;
}) {
  const navigate = useNavigate();
  const sair = useSairDoAssistente('/compras/pedidos');
  const voltarUm = useVoltar('/compras/pedidos');
  const [rodada, setRodada] = useState(0);

  if (props.sub === 'novo') {
    return (
      <NovoPedido
        api={props.api}
        aoCancelar={() => sair()}
        aoCadastrarFornecedor={props.aoCadastrarFornecedor}
        fornecedorNovoId={props.fornecedorNovoId}
        aoUsarFornecedorNovo={props.aoUsarFornecedorNovo}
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
