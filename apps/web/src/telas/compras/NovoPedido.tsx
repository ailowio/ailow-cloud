import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Group, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useLocation, useNavigate } from 'react-router';
import { IconCheck, IconChevronRight, IconTruck } from '@tabler/icons-react';
import type { Fornecedor } from '@ailow/shared';
import { totalDoPedido } from '@ailow/shared/puro';
import type { Api } from '../../api/endpoints';
import { Valor } from '../../componentes';
import { QuadroDoAssistente, avisoDoPasso, usePassoNoHistorico } from '../../componentes/Assistente';
import { estadoDoPasso } from '../../componentes/navegacao';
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
import {
  type DadosRascunhoPedido,
  type RascunhoPedidoLido,
  apagarRascunhoPedido,
  gravarRascunhoPedido,
  lerRascunhoPedido,
  rascunhoPedidoTemConteudo,
} from './rascunho-pedido';
import { armazemDoNavegador } from '../produtos/rascunho-produto';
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
  const forn = useCarregar(async () => {
    const [r, eu] = await Promise.all([
      props.api.fornecedores(),
      // S30: só para saber de quem é o rascunho; sem resposta, o assistente funciona sem rascunho.
      props.api.eu().catch(() => null),
    ]);
    return { ...r, itens: r.fornecedores, usuarioId: eu?.usuario.id ?? null };
  });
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
      usuarioId={forn.carga.dados.usuarioId}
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
  /** Dono do rascunho no aparelho; `null` = sem rascunho. */
  usuarioId: string | null;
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
  // Nome do fornecedor de um rascunho restaurado (o objeto inteiro só existe depois de escolher de novo).
  const [nomeRestaurado, setNomeRestaurado] = useState('');
  // Rascunho de uma sessão anterior; chegar do cadastro de fornecedor (já escolhido) dispensa a oferta.
  const [oferta, setOferta] = useState<RascunhoPedidoLido | null>(() =>
    props.usuarioId && !props.fornecedorNovoId ? lerRascunhoPedido(armazemDoNavegador(), props.usuarioId, Date.now()) : null,
  );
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
  const nomeForn = escolhido?.nome ?? nomeRestaurado;
  const navigate = useNavigate();
  const location = useLocation();

  // S30 · D4, A8: rascunho do pedido no aparelho (mesmo desenho do Novo produto): tudo o que já foi escolhido, gravado
  // ~400 ms depois da última mudança. Com oferta pendente nada é gravado por cima.
  const dadosRascunho: DadosRascunhoPedido = {
    passo: atual,
    passos: [...PASSOS_PEDIDO],
    fornecedorId: r.fornecedorId,
    fornecedorNome: nomeForn,
    linhas: r.linhas,
  };
  const gravavel = props.usuarioId !== null && oferta === null && rascunhoPedidoTemConteudo(dadosRascunho);
  const dadosJson = JSON.stringify(dadosRascunho);
  const gravarPendente = useRef<(() => void) | null>(null);
  /** Pedido já salvo: nenhuma gravação atrasada pode ressuscitar o rascunho. */
  const concluido = useRef(false);
  useEffect(() => {
    if (!gravavel || props.usuarioId === null) return;
    const usuario = props.usuarioId;
    const gravar = () => {
      gravarPendente.current = null;
      if (concluido.current) return;
      gravarRascunhoPedido(armazemDoNavegador(), usuario, JSON.parse(dadosJson) as DadosRascunhoPedido, Date.now());
    };
    gravarPendente.current = gravar;
    const t = window.setTimeout(gravar, 400);
    return () => window.clearTimeout(t);
  }, [dadosJson, gravavel, props.usuarioId]);
  // Saiu do assistente (Cancelar, seta) com uma gravação ainda no ar: grava agora, o rascunho fica para depois.
  useEffect(() => () => gravarPendente.current?.(), []);

  const pecasDoRascunho = oferta ? oferta.dados.linhas.reduce((soma, l) => soma + l.quantidade, 0) : 0;

  function descartarOferta() {
    if (props.usuarioId) apagarRascunhoPedido(armazemDoNavegador(), props.usuarioId);
    setOferta(null);
  }

  async function continuarRascunho() {
    if (!oferta) return;
    const d = oferta.dados;
    setR({ fornecedorId: d.fornecedorId, linhas: d.linhas });
    setNomeRestaurado(d.fornecedorNome);
    setOferta(null);
    // Refaz uma entrada de histórico por passo até o salvo: o Voltar continua recuando um passo por vez.
    const alvo = PASSOS_PEDIDO.indexOf(d.passo as PassoPedido);
    for (let i = indice + 1; i <= alvo; i++) {
      await navigate(location.pathname + location.search, { state: estadoDoPasso(PASSOS_PEDIDO[i] as string, i) });
    }
  }

  async function salvar() {
    const corpo = pedidoParaApi(r);
    if (!corpo) return;
    let id = '';
    const ok = await rodar(async () => {
      id = (await props.api.criarPedidoCompra(corpo)).id;
    }, 'Pedido em rascunho');
    if (ok) {
      // Salvou: o rascunho cumpriu o papel (Cancelar, ao contrário, o mantém).
      concluido.current = true;
      gravarPendente.current = null;
      if (props.usuarioId) apagarRascunhoPedido(armazemDoNavegador(), props.usuarioId);
      props.aoCriar(id);
    }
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
      {oferta && (
        <Alert color="marca" variant="light" title="Você tem um pedido começado" data-rascunho-oferta>
          <Stack gap="xs">
            <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
              {oferta.dados.fornecedorNome.trim() !== '' ? `${oferta.dados.fornecedorNome.trim()}, ` : ''}
              {pecasDoRascunho} {pecasDoRascunho === 1 ? 'peça' : 'peças'}, salvo em{' '}
              {new Date(oferta.salvoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}.
            </Text>
            <Button h={48} fw={700} onClick={() => void continuarRascunho()}>
              Continuar de onde parou
            </Button>
            <Button h={48} variant="outline" color="gray" onClick={descartarOferta}>
              Começar de novo
            </Button>
          </Stack>
        </Alert>
      )}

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
            {nomeForn}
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
