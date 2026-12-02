import { useEffect, useMemo, useState } from 'react';
import { Group, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { IconCheck, IconChevronRight, IconTruck } from '@tabler/icons-react';
import type { Fornecedor } from '@ailow/shared';
import { totalDoPedido } from '@ailow/shared/puro';
import type { Api } from '../../api/endpoints';
import { Valor } from '../../componentes';
import { QuadroDoAssistente, avisoDoPasso, usePassoNoHistorico } from '../../componentes/Assistente';
import { AVISO_CORTE, avisoDeCorte, mesclarBusca } from '../../lib/busca-servidor';
import { camposDoFornecedor } from '../../lib/campos-busca-listas';
import { reaisParaCentavos } from '../../lib/dinheiro';
import { useBuscaNoServidor, useTextoComEspera } from '../../lib/useBuscaNoServidor';
import { useMaisPaginas } from '../../lib/useMaisPaginas';
import { CarregarMais } from '../../componentes/CarregarMais';
import { useSalvarComToast } from '../config/comum';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { PecasDoPedido } from './PecasDoPedido';
import {
  PASSOS_PEDIDO,
  type PassoPedido,
  type RascunhoPedido,
  pedidoParaApi,
  validarPassoPedido,
} from './pedido-passos';
import { mensagemCompras } from './rotulos';

const TITULOS: Record<PassoPedido, string> = {
  fornecedor: 'De quem vai comprar?',
  pecas: 'Quais peças?',
  confirmar: 'Confira e salve',
};

/** RF-COM-02 em passos curtos (fornecedor → peças → confirmar, S13): salva como rascunho; o envio é na ficha do pedido. */
export function NovoPedido(props: {
  api: Api;
  aoCancelar: () => void;
  aoCriar: (id: string) => void;
  /** S28 · D1: abre o cadastro de fornecedor (o mesmo assistente) sem sair do fluxo do pedido. */
  aoCadastrarFornecedor: () => void;
  /** Fornecedor recém-cadastrado a partir daqui: volta já escolhido. */
  fornecedorNovoId?: string | null;
  /** Avisa que o fornecedor recém-cadastrado já foi aplicado (não escolher de novo em outra visita). */
  aoUsarFornecedorNovo?: () => void;
}) {
  const forn = useCarregar(() => props.api.fornecedores().then((r) => ({ ...r, itens: r.fornecedores })));
  if (forn.carga.fase === 'carregando') return <Carregando linhas={3} />;
  if (forn.carga.fase === 'erro') return <ErroCarregar mensagem={forn.carga.mensagem} aoTentar={forn.tentarDeNovo} />;
  if (forn.carga.dados.fornecedores.length === 0) {
    return (
      <UnstyledButton
        className="ailow-bloco"
        data-cadastrar-fornecedor
        mih={72}
        p="md"
        w="100%"
        aria-label="Cadastrar fornecedor"
        onClick={props.aoCadastrarFornecedor}
      >
        <Group wrap="nowrap" gap="md">
          <IconTruck aria-hidden style={{ flexShrink: 0 }} />
          <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
            <Text fw={650} fz="lg">
              Cadastre um fornecedor
            </Text>
            <Text size="sm" c="dimmed">
              Antes do pedido, informe quem vai receber o WhatsApp. Toque aqui para cadastrar.
            </Text>
          </Stack>
          <IconChevronRight aria-hidden style={{ flexShrink: 0 }} />
        </Group>
      </UnstyledButton>
    );
  }
  return (
    <Assistente
      api={props.api}
      primeiraPagina={forn.carga.dados}
      versao={forn.carga}
      aoCancelar={props.aoCancelar}
      aoCriar={props.aoCriar}
      fornecedorNovoId={props.fornecedorNovoId ?? null}
      aoUsarFornecedorNovo={props.aoUsarFornecedorNovo}
    />
  );
}

function Assistente(props: {
  api: Api;
  /** 1ª página de fornecedores do servidor; "Carregar mais" traz as próximas (ADR 016). */
  primeiraPagina: { itens: Fornecedor[]; proximo: string | null };
  versao: unknown;
  aoCancelar: () => void;
  aoCriar: (id: string) => void;
  fornecedorNovoId: string | null;
  aoUsarFornecedorNovo?: () => void;
}) {
  const mais = useMaisPaginas(props.primeiraPagina, (depois) =>
    props.api.fornecedores(undefined, depois).then((x) => ({ itens: x.fornecedores, proximo: x.proximo })),
  );
  const fornecedores = mais.todos as Fornecedor[];
  const cortada = mais.proximo !== null;
  const [r, setR] = useState<RascunhoPedido>({ fornecedorId: null, linhas: [] });
  // O escolhido pode ter vindo da busca no servidor (fora dos 200 carregados): guarda o objeto inteiro.
  const [escolhido, setEscolhido] = useState<Fornecedor | null>(null);
  const [textoForn, setTextoForn] = useState('');
  const buscaForn = useTextoComEspera(textoForn);
  const servidorForn = useBuscaNoServidor(
    cortada,
    buscaForn,
    async (q) => {
      const x = await props.api.fornecedores(q);
      return { itens: x.fornecedores, truncado: x.truncado };
    },
    props.versao,
  );
  const fornecedoresVisiveis = useMemo(
    () =>
      buscaForn === '' ? fornecedores : mesclarBusca(fornecedores, servidorForn.itens, buscaForn, camposDoFornecedor, (f) => f.id),
    [fornecedores, servidorForn.itens, buscaForn],
  );
  const { atual, indice, ultimo, avancar, recuar } = usePassoNoHistorico(PASSOS_PEDIDO);
  const { pendente, rodar } = useSalvarComToast(mensagemCompras);

  // S28 · D1: o fornecedor cadastrado a partir deste fluxo já volta escolhido (da 1ª página ou, se não estiver nela, do servidor).
  // biome-ignore lint/correctness/useExhaustiveDependencies: roda uma vez, na chegada; o pai zera o id logo depois
  useEffect(() => {
    const id = props.fornecedorNovoId;
    if (!id) return;
    let vivo = true;
    const escolher = (f: Fornecedor) => {
      if (!vivo) return;
      setEscolhido(f);
      setR((x) => ({ ...x, fornecedorId: f.id }));
    };
    const achado = props.primeiraPagina.itens.find((f) => f.id === id);
    if (achado) escolher(achado);
    else void props.api.fornecedor(id).then(escolher, () => undefined);
    props.aoUsarFornecedorNovo?.();
    return () => {
      vivo = false;
    };
  }, []);

  const total = totalDoPedido(
    r.linhas.map((l) => ({ quantidade: l.quantidade, custoCentavos: reaisParaCentavos(l.custoTexto) ?? 0 })),
  );
  const fornecedor = escolhido ?? undefined;

  async function salvar() {
    const corpo = pedidoParaApi(r);
    if (!corpo) return;
    let id = '';
    const ok = await rodar(async () => {
      id = (await props.api.criarPedidoCompra(corpo)).id;
    }, 'Pedido em rascunho');
    if (ok) props.aoCriar(id);
  }

  // O botão principal nunca fica desabilitado: o que falta vira toast (não mexe no layout) e a pessoa fica no passo.
  function principal() {
    const problema = validarPassoPedido(atual, r);
    if (problema) {
      avisoDoPasso(problema);
      return;
    }
    if (ultimo) void salvar();
    else avancar();
  }

  return (
    <QuadroDoAssistente
      passo={atual}
      titulo={TITULOS[atual]}
      indice={indice}
      total={PASSOS_PEDIDO.length}
      rotuloPrincipal={ultimo ? 'Salvar rascunho' : 'Continuar'}
      aoPrincipal={principal}
      aoCancelar={props.aoCancelar}
      aoVoltar={recuar}
      ocupado={pendente}
    >
      {atual === 'fornecedor' && (
        <Stack gap="xs" role="group" aria-label="Fornecedor">
          <TextInput
            size="lg"
            aria-label="Buscar fornecedor"
            placeholder="Nome ou WhatsApp"
            autoComplete="off"
            maxLength={80}
            value={textoForn}
            onChange={(e) => setTextoForn(e.currentTarget.value)}
          />
          {fornecedoresVisiveis.length === 0 && (
            <Text size="sm" c="dimmed">
              Nenhum fornecedor encontrado. Tente outro pedaço do nome ou o WhatsApp.
            </Text>
          )}
          {fornecedoresVisiveis.map((f) => {
            const marcado = r.fornecedorId === f.id;
            return (
              <UnstyledButton
                key={f.id}
                className="ailow-bloco"
                mih={56}
                p="sm"
                w="100%"
                aria-pressed={marcado}
                data-destaque={marcado ? 'true' : 'false'}
                onClick={() => {
                  setEscolhido(f);
                  setR((x) => ({ ...x, fornecedorId: f.id }));
                }}
              >
                <Group wrap="nowrap" gap="xs">
                  {marcado && <IconCheck size={20} aria-hidden />}
                  <Text fw={650} style={{ overflowWrap: 'anywhere' }}>
                    {f.nome}
                  </Text>
                </Group>
              </UnstyledButton>
            );
          })}
          {avisoDeCorte(cortada, buscaForn, servidorForn.truncado) && (
            <Text size="sm" c="dimmed" data-aviso-corte>
              {AVISO_CORTE}
            </Text>
          )}
          {buscaForn === '' && (
            <CarregarMais proximo={mais.proximo} carregando={mais.carregando} quantos={fornecedores.length} aoTocar={mais.carregarMais} />
          )}
        </Stack>
      )}

      {atual === 'pecas' && (
        // S29 · D2, D3, A7: o mesmo Catálogo/Lista e o mesmo carrinho da Nova venda (PecasDoPedido).
        <PecasDoPedido api={props.api} linhas={r.linhas} aoMudar={(linhas) => setR((x) => ({ ...x, linhas }))} />
      )}

      {atual === 'confirmar' && (
        <Stack gap={6} p="sm" className="ailow-cartao">
          <Text fw={650} fz="lg" style={{ overflowWrap: 'anywhere' }}>
            {fornecedor?.nome}
          </Text>
          {r.linhas.map((l) => (
            <Text key={l.sku_id} size="sm" style={{ overflowWrap: 'anywhere' }}>
              {l.quantidade}× {l.rotulo} · R$ {l.custoTexto}
            </Text>
          ))}
          {total.ok && (
            <Text fw={700}>
              Total <Valor centavos={total.totalCentavos} destaque />
            </Text>
          )}
          <Text size="sm" c="dimmed">
            Fica como rascunho. O envio pelo WhatsApp é na ficha do pedido.
          </Text>
        </Stack>
      )}
    </QuadroDoAssistente>
  );
}
