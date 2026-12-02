import { useMemo, useState } from 'react';
import { Button, Group, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { IconBrandWhatsapp, IconPlus, IconSearch } from '@tabler/icons-react';
import { Navigate, useNavigate } from 'react-router';
import { useSairDoAssistente } from '../../componentes/navegacao';
import type { Fornecedor } from '@ailow/shared';
import { mascararCelular, normalizarCelular } from '@ailow/shared/puro';
import type { Api } from '../../api/endpoints';
import { EstadoVazio } from '../../componentes';
import { Paginacao, usePaginacao } from '../../componentes/Paginacao';
import { AVISO_CORTE, avisoDeCorte, mesclarBusca } from '../../lib/busca-servidor';
import { ITENS_POR_PAGINA, camposDoFornecedor } from '../../lib/campos-busca-listas';
import { useBuscaNoServidor, useTextoComEspera } from '../../lib/useBuscaNoServidor';
import { useMaisPaginas } from '../../lib/useMaisPaginas';
import { CarregarMais } from '../../componentes/CarregarMais';
import { QuadroDoAssistente, avisoDoPasso, usePassoNoHistorico } from '../../componentes/Assistente';
import { useSalvarComToast } from '../config/comum';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import {
  PASSOS_FORNECEDOR,
  type PassoFornecedor,
  type RascunhoFornecedor,
  fornecedorParaApi,
  validarPassoFornecedor,
} from './fornecedor-passos';
import { formatarCnpj } from './formato-cnpj';
import { mensagemCompras } from './rotulos';

const SEM_FORNECEDORES: Fornecedor[] = [];

const TITULOS: Record<PassoFornecedor, string> = {
  nome: 'Qual é o nome do fornecedor?',
  contato: 'Como falar com ele?',
  confirmar: 'Confira e salve',
};

/**
 * RF-COM-01: lista, cadastro e edição de fornecedores (cadastro e edição em passos, S13).
 * Rotas: /compras/fornecedores, /compras/fornecedores/novo e /compras/fornecedores/editar (`sub` é o trecho depois de fornecedores).
 * A edição leva o fornecedor escolhido na memória; recarregar a página (sem ele) volta à lista.
 */
export function Fornecedores(props: {
  api: Api;
  sub?: string;
  /** S28 · D1: o cadastro foi aberto pelo Novo pedido; ao salvar, avisa o id para o pedido já vir com ele escolhido. */
  aoCadastradoNoPedido?: (id: string) => void;
}) {
  const navigate = useNavigate();
  const sair = useSairDoAssistente('/compras/fornecedores');
  const [editando, setEditando] = useState<Fornecedor | null>(null);
  const [rodada, setRodada] = useState(0);

  if (props.sub === 'editar' && !editando) return <Navigate to="/compras/fornecedores" replace />;
  if (props.sub === 'novo' || props.sub === 'editar') {
    return (
      <FormFornecedor
        api={props.api}
        inicial={props.sub === 'editar' ? editando : null}
        aoCancelar={() => sair()}
        aoSalvar={(id) => {
          setRodada((r) => r + 1);
          if (props.sub === 'novo') props.aoCadastradoNoPedido?.(id);
          sair();
        }}
      />
    );
  }
  if (props.sub) return <Navigate to="/compras/fornecedores" replace />;

  return (
    <Lista
      key={rodada}
      api={props.api}
      aoNovo={() => navigate('/compras/fornecedores/novo')}
      aoEditar={(f) => {
        setEditando(f);
        navigate('/compras/fornecedores/editar');
      }}
    />
  );
}

function Lista(props: { api: Api; aoNovo: () => void; aoEditar: (f: Fornecedor) => void }) {
  const [texto, setTexto] = useState('');
  const busca = useTextoComEspera(texto);

  return (
    <Stack gap="md">
      <Button h={48} leftSection={<IconPlus aria-hidden />} onClick={props.aoNovo}>
        Novo fornecedor
      </Button>
      <TextInput
        size="lg"
        aria-label="Buscar fornecedor"
        placeholder="Nome ou WhatsApp"
        leftSection={<IconSearch aria-hidden />}
        autoComplete="off"
        maxLength={80}
        value={texto}
        onChange={(e) => setTexto(e.currentTarget.value)}
      />
      <Resultados api={props.api} busca={busca} aoEditar={props.aoEditar} />
    </Stack>
  );
}

function Resultados(props: { api: Api; busca: string; aoEditar: (f: Fornecedor) => void }) {
  // Lista carregada uma vez (o servidor corta em 200); busca ampla e paginação no cliente. Cortada: a busca
  // também pergunta ao servidor (?q=) e une.
  const { carga, tentarDeNovo } = useCarregar(() => props.api.fornecedores().then((r) => ({ ...r, itens: r.fornecedores })));
  // ADR 016: "Carregar mais" traz as próximas páginas do servidor.
  const mais = useMaisPaginas(carga.fase === 'pronto' ? carga.dados : null, (depois) =>
    props.api.fornecedores(undefined, depois).then((r) => ({ itens: r.fornecedores, proximo: r.proximo })),
  );
  const todos = carga.fase === 'pronto' ? mais.todos : SEM_FORNECEDORES;
  const cortada = carga.fase === 'pronto' && mais.proximo !== null;
  const servidor = useBuscaNoServidor(
    cortada,
    props.busca,
    async (q) => {
      const r = await props.api.fornecedores(q);
      return { itens: r.fornecedores, truncado: r.truncado };
    },
    carga,
  );
  const filtrados = useMemo(
    () => (props.busca === '' ? todos : mesclarBusca(todos, servidor.itens, props.busca, camposDoFornecedor, (f) => f.id)),
    [todos, servidor.itens, props.busca],
  );
  const pag = usePaginacao(filtrados, ITENS_POR_PAGINA, props.busca);
  if (carga.fase === 'carregando') return <Carregando linhas={3} />;
  if (carga.fase === 'erro') return <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />;
  if (filtrados.length === 0) {
    return props.busca !== '' ? (
      <EstadoVazio titulo="Nenhum fornecedor encontrado" texto="Tente outro pedaço do nome, o WhatsApp ou o CNPJ." />
    ) : (
      <EstadoVazio titulo="Nenhum fornecedor" texto="Cadastre quem manda as peças para montar o pedido." />
    );
  }
  return (
    <Stack gap="sm">
      {pag.itens.map((f) => (
        // S33 · D9: mesmo estilo do card de pedido; o nome nunca é truncado (D23).
        <UnstyledButton key={f.id} className="ailow-bloco" data-fornecedor mih={72} p="md" w="100%" onClick={() => props.aoEditar(f)}>
          <Stack gap={6}>
            <Text fw={700} fz="xl" data-fornecedor-nome style={{ overflowWrap: 'anywhere' }}>
              {f.nome}
            </Text>
            <Group gap="xs" align="center" wrap="nowrap">
              <IconBrandWhatsapp size={18} aria-hidden style={{ flexShrink: 0 }} />
              <Text fw={600} data-fornecedor-whatsapp style={{ fontVariantNumeric: 'tabular-nums' }}>
                {mascararCelular(f.whatsapp)}
              </Text>
            </Group>
            {f.cnpj && (
              <Text size="sm" c="dimmed" data-fornecedor-cnpj style={{ overflowWrap: 'anywhere' }}>
                CNPJ {formatarCnpj(f.cnpj)}
              </Text>
            )}
          </Stack>
        </UnstyledButton>
      ))}
      {avisoDeCorte(cortada, props.busca, servidor.truncado) && (
        <Text size="sm" c="dimmed" data-aviso-corte>
          {AVISO_CORTE}
        </Text>
      )}
      {/* "Carregar mais" acima da paginação sticky: se ficar embaixo, o rodapé cobre o botão e o toque não chega. */}
      {props.busca === '' && <CarregarMais proximo={mais.proximo} carregando={mais.carregando} quantos={todos.length} aoTocar={mais.carregarMais} />}
      <Paginacao pagina={pag.pagina} totalPaginas={pag.totalPaginas} aoMudar={pag.irPara} />
    </Stack>
  );
}

function FormFornecedor(props: {
  api: Api;
  inicial: Fornecedor | null;
  aoCancelar: () => void;
  aoSalvar: (id: string) => void;
}) {
  const [r, setR] = useState<RascunhoFornecedor>(() => ({
    nome: props.inicial?.nome ?? '',
    whatsapp: props.inicial ? mascararCelular(props.inicial.whatsapp) : '',
    cnpj: props.inicial?.cnpj ?? '',
  }));
  const { atual, indice, ultimo, avancar, recuar } = usePassoNoHistorico(PASSOS_FORNECEDOR);
  const { pendente, rodar } = useSalvarComToast(mensagemCompras);
  const mudar = (parcial: Partial<RascunhoFornecedor>) => setR((x) => ({ ...x, ...parcial }));
  const numero = normalizarCelular(r.whatsapp);

  async function salvar() {
    const corpo = fornecedorParaApi(r);
    if (!corpo) return;
    let id = props.inicial?.id ?? '';
    const ok = await rodar(async () => {
      id = props.inicial ? (await props.api.editarFornecedor(props.inicial.id, corpo)).id : (await props.api.criarFornecedor(corpo)).id;
    }, props.inicial ? 'Fornecedor atualizado' : 'Fornecedor cadastrado');
    if (ok) props.aoSalvar(id);
  }

  // O botão principal nunca fica desabilitado: o que falta vira toast (não mexe no layout) e a pessoa fica no passo.
  function principal() {
    const problema = validarPassoFornecedor(atual, r);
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
      total={PASSOS_FORNECEDOR.length}
      rotuloPrincipal={ultimo ? 'Salvar fornecedor' : 'Continuar'}
      aoPrincipal={principal}
      aoCancelar={props.aoCancelar}
      aoVoltar={recuar}
      ocupado={pendente}
    >
      {atual === 'nome' && (
        <TextInput
          label="Nome"
          required
          size="lg"
          maxLength={80}
          autoComplete="off"
          placeholder="Ex.: Malhas Sul"
          value={r.nome}
          onChange={(e) => mudar({ nome: e.currentTarget.value })}
        />
      )}

      {atual === 'contato' && (
        <Stack gap="lg">
          <TextInput
            label="WhatsApp com DDD"
            required
            size="lg"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            maxLength={40}
            placeholder="(11) 91234-5678"
            value={r.whatsapp}
            onChange={(e) => mudar({ whatsapp: e.currentTarget.value })}
            description={numero !== null ? `Fica ${mascararCelular(numero)}` : 'O pedido é enviado por este número.'}
          />
          <TextInput
            label="CNPJ (opcional)"
            size="lg"
            inputMode="numeric"
            autoComplete="off"
            maxLength={22}
            placeholder="12.345.678/0001-95"
            value={r.cnpj}
            onChange={(e) => mudar({ cnpj: e.currentTarget.value })}
          />
        </Stack>
      )}

      {atual === 'confirmar' && (
        <Stack gap={4} p="sm" className="ailow-cartao">
          <Text fw={650} fz="lg" style={{ overflowWrap: 'anywhere' }}>
            {r.nome.trim()}
          </Text>
          <Text c="dimmed" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {numero !== null ? mascararCelular(numero) : r.whatsapp}
          </Text>
          <Text>{r.cnpj.trim() === '' ? 'Sem CNPJ' : `CNPJ ${r.cnpj.trim()}`}</Text>
        </Stack>
      )}
    </QuadroDoAssistente>
  );
}
