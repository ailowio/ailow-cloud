import { useEffect, useMemo, useState } from 'react';
import { Alert, Center, SegmentedControl, Stack, Text, TextInput } from '@mantine/core';
import {
  IconAlertCircle,
  IconCamera,
  IconLayoutGrid,
  IconList,
  IconPlus,
  IconReportAnalytics,
  IconShoppingCartCheck,
} from '@tabler/icons-react';
import { chaveCor, type Perfil, type Produto } from '@ailow/shared';
import type { Api } from '../../api/endpoints';
import { GradeAcoes } from '../../componentes/GradeAcoes';
import { Paginacao, usePaginacao } from '../../componentes/Paginacao';
import { avisarErro } from '../../lib/avisos';
import { AVISO_CORTE, avisoDeCorte, mesclarBusca } from '../../lib/busca-servidor';
import { useBuscaNoServidor, useTextoComEspera } from '../../lib/useBuscaNoServidor';
import { amostraDaCor } from '../produtos/grade';
import { camposDoProduto } from '../produtos/busca-produto';
import { Carregando, useCarregar } from '../estados';
import { BarraCarrinho } from './BarraCarrinho';
import { CartaoPecaVenda } from './CartaoPecaVenda';
import {
  type ItemVenda,
  acrescentar,
  caracteristicasDoSku,
  mudarQuantidade,
  quantidadeItens,
  subtotalCentavos,
} from './carrinho';
import { Scanner } from './Scanner';
import { WizardCatalogo } from './WizardCatalogo';

const SEM_PRODUTOS: Produto[] = [];
/** D-V4: duração do toast de aviso da venda (sem estoque, peça não achada). */
const DURACAO_AVISO_MS = 5000;
/** Opções de peças por página na busca da venda; padrão 5. */
const POR_PAGINA_OPCOES = [5, 10, 20] as const;
const POR_PAGINA_PADRAO = 5;
/** Altura aproximada da barra sticky do carrinho (empurra a paginação). */
const ALTURA_BARRA_CARRINHO = 64;

function pecaDe(produto: Produto, sku: Produto['skus'][number]): Omit<ItemVenda, 'qtd'> {
  return {
    skuId: sku.id,
    codigo: sku.codigo,
    nome: produto.nome,
    detalhe: sku.eixos?.length
      ? sku.eixos.map((e) => e.valor).join(' · ')
      : `${sku.tamanho} · ${sku.cor}`,
    caracteristicas: caracteristicasDoSku(sku),
    precoCentavos: produto.preco_centavos,
    estoque: sku.estoque,
    estoqueMinimo: sku.estoque_minimo,
  };
}

function amostraDe(cor: string, mapa: Map<string, string | null>): string | null {
  return mapa.get(chaveCor(cor)) ?? amostraDaCor(cor);
}

/** RF-VEN-02/03/04: escanear ou buscar; carrinho em barra sticky (lista completa em /vendas/carrinho). */
export function MontarVenda(props: {
  api: Api;
  perfil: Perfil;
  itens: ItemVenda[];
  aoMudar: (itens: ItemVenda[]) => void;
  aoFechar: () => void;
  aoCarrinho: () => void;
  aoRelatorio: () => void;
  /** V03: só Dono — abre o assistente embutido em Vendas (carrinho intacto). */
  aoNovoProduto: () => void;
  /** Código a buscar depois de criar um produto a partir da venda. */
  buscaInicial?: string;
}) {
  const [busca, setBusca] = useState(props.buscaInicial ?? '');
  const [lendo, setLendo] = useState(false);
  /**
   * D-V3: visão da tela (só em memória, sem preferência gravada): lista com busca ou catálogo embutido.
   * C1 (S10): abre em Catálogo; só abre direto na Lista quando chega um código a buscar (volta de Novo produto).
   */
  const [visao, setVisao] = useState<'lista' | 'catalogo'>(props.buscaInicial !== undefined ? 'lista' : 'catalogo');
  const [porPagina, setPorPagina] = useState(POR_PAGINA_PADRAO);
  const consulta = useTextoComEspera(busca, 250);
  const dono = props.perfil === 'dono';

  useEffect(() => {
    if (props.buscaInicial !== undefined) setBusca(props.buscaInicial);
  }, [props.buscaInicial]);

  const { carga, recarregar } = useCarregar(() => props.api.produtos());
  const sugestoes = useCarregar(() => props.api.sugestoesVenda());
  const grade = useCarregar(() => props.api.opcoesGrade());

  useEffect(() => {
    if (props.buscaInicial !== undefined) {
      void recarregar();
      void sugestoes.recarregar();
    }
  }, [props.buscaInicial, recarregar, sugestoes.recarregar]);
  const mapaAmostra = useMemo(() => {
    const m = new Map<string, string | null>();
    if (grade.carga.fase !== 'pronto') return m;
    for (const c of grade.carga.dados.cores) m.set(chaveCor(c.nome), c.amostra);
    return m;
  }, [grade.carga]);

  const todos = carga.fase === 'pronto' ? carga.dados.produtos : SEM_PRODUTOS;
  const cortada = carga.fase === 'pronto' && carga.dados.truncado;
  const servidor = useBuscaNoServidor(
    cortada,
    consulta,
    async (q) => {
      const r = await props.api.produtos(q);
      return { itens: r.produtos, truncado: r.truncado };
    },
    carga,
  );
  const linhas = useMemo(() => {
    if (consulta === '') {
      const sugeridos = sugestoes.carga.fase === 'pronto' ? sugestoes.carga.dados.produtos : SEM_PRODUTOS;
      return sugeridos.flatMap((p) =>
        p.skus.map((s) => ({ key: s.id, peca: pecaDe(p, s), amostra: amostraDe(s.cor, mapaAmostra) })),
      );
    }
    const achados = mesclarBusca(todos, servidor.itens, consulta, camposDoProduto, (p) => p.id);
    return achados.flatMap((p) =>
      p.skus.map((s) => ({ key: s.id, peca: pecaDe(p, s), amostra: amostraDe(s.cor, mapaAmostra) })),
    );
  }, [todos, servidor.itens, consulta, sugestoes.carga, mapaAmostra]);
  const pag = usePaginacao(linhas, porPagina);
  const carregando =
    (busca.trim() !== '' && (carga.fase === 'carregando' || busca.trim() !== consulta)) ||
    (consulta === '' && sugestoes.carga.fase === 'carregando');
  const erroBusca = carga.fase === 'erro' ? 'Não consegui buscar. Verifique a conexão e tente de novo.' : null;
  const qtdCarrinho = quantidadeItens(props.itens);
  const temCarrinho = qtdCarrinho > 0;
  const mostrandoSugestoes = consulta === '';

  /** VN-A4 / D-V4: aviso da venda (sem estoque, peça não achada) é toast vermelho de 5 s, visível sem rolar. */
  function avisar(mensagem: string | null) {
    if (mensagem) avisarErro(mensagem, DURACAO_AVISO_MS);
  }

  function entrar(peca: Omit<ItemVenda, 'qtd'>) {
    const r = acrescentar(props.itens, peca);
    props.aoMudar(r.itens);
    avisar(r.aviso);
  }

  function ajustar(codigo: string, delta: number) {
    const r = mudarQuantidade(props.itens, codigo, delta);
    props.aoMudar(r.itens);
    avisar(r.aviso);
  }

  async function aoCodigo(codigo: string) {
    setLendo(false);
    try {
      const sku = await props.api.skuPorCodigo(codigo);
      entrar({
        skuId: sku.id,
        codigo: sku.codigo,
        nome: sku.nome,
        detalhe: `${sku.tamanho} · ${sku.cor}`,
        caracteristicas: caracteristicasDoSku(sku),
        precoCentavos: sku.preco_centavos,
        estoque: sku.estoque,
      });
    } catch {
      avisar('Não achei essa peça. Confira a etiqueta ou use Buscar.');
    }
  }

  if (lendo) return <Scanner aoCodigo={(c) => void aoCodigo(c)} aoFechar={() => setLendo(false)} />;

  const icone = 24;
  const acoes = [
    { id: 'escanear', rotulo: 'Escanear', icone: <IconCamera size={icone} stroke={1.75} />, aoTocar: () => setLendo(true) },
    ...(dono
      ? [
          {
            id: 'novo-produto',
            rotulo: 'Novo produto',
            icone: <IconPlus size={icone} stroke={1.75} />,
            aoTocar: props.aoNovoProduto,
          },
        ]
      : []),
    {
      id: 'gerenciar',
      rotulo: 'Gerenciar',
      descricao: 'Gerenciar vendas (Relatório)',
      icone: <IconReportAnalytics size={icone} stroke={1.75} />,
      aoTocar: props.aoRelatorio,
    },
    {
      id: 'fechar',
      rotulo: 'Finalizar',
      icone: <IconShoppingCartCheck size={icone} stroke={1.75} />,
      aoTocar: props.aoFechar,
      desabilitado: props.itens.length === 0,
      destaque: true,
    },
  ];

  return (
    <Stack gap="sm">
      {/* D-V3: todas as ações numa linha (Dono 4, Vendedor 3). */}
      <GradeAcoes cols={dono ? 4 : 3} densidade="compacta" acoes={acoes} />
      <SegmentedControl
        fullWidth
        size="md"
        className="ailow-visao"
        aria-label="Visão das peças"
        value={visao}
        onChange={(v) => setVisao(v as 'lista' | 'catalogo')}
        color="var(--ailow-acao)"
        style={{ '--sc-label-color': 'var(--ailow-sobre-acao)' }}
        styles={{ label: { minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' } }}
        data={[
          {
            value: 'lista',
            label: (
              <Center style={{ gap: 8 }}>
                <IconList size={18} stroke={1.75} aria-hidden />
                <span>Lista</span>
              </Center>
            ),
          },
          {
            value: 'catalogo',
            label: (
              <Center style={{ gap: 8 }}>
                <IconLayoutGrid size={18} stroke={1.75} aria-hidden />
                <span>Catálogo</span>
              </Center>
            ),
          },
        ]}
      />
      {visao === 'catalogo' && (
        <WizardCatalogo embutido aberto api={props.api} aoFechar={() => setVisao('lista')} aoEscolher={entrar} />
      )}
      {visao === 'lista' && (
        <>
      {/* No celular o teclado só abre ao tocar em Buscar (sem foco automático). */}
      <TextInput size="lg" label="Buscar" placeholder="Nome, código ou preço" value={busca} onChange={(e) => setBusca(e.currentTarget.value)} autoComplete="off" />
      {carregando && <Carregando linhas={2} />}
      {erroBusca && (
        <Alert color="red" icon={<IconAlertCircle />} role="alert">
          {erroBusca}
        </Alert>
      )}
      {!carregando && consulta !== '' && linhas.length === 0 && !erroBusca && (
        <Text c="dimmed">Nenhuma peça com esse texto. Confira o nome ou o código.</Text>
      )}
      {!carregando && mostrandoSugestoes && linhas.length === 0 && sugestoes.carga.fase === 'pronto' && (
        <Text c="dimmed">Nenhuma peça com estoque. Cadastre produtos ou use Buscar.</Text>
      )}
      {mostrandoSugestoes && linhas.length > 0 && (
        <Text size="sm" c="dimmed">
          Sugestões
        </Text>
      )}
      <Stack gap="xs">
        {pag.itens.map(({ key, peca, amostra }) => {
          const noCarrinho = props.itens.find((i) => i.skuId === peca.skuId);
          return (
            <CartaoPecaVenda
              key={key}
              peca={peca}
              amostra={amostra}
              qtdNoCarrinho={noCarrinho?.qtd ?? 0}
              aoTocar={() => entrar(peca)}
              aoMudarQtd={(delta) => ajustar(peca.codigo, delta)}
            />
          );
        })}
        {avisoDeCorte(cortada, consulta, servidor.truncado) && consulta !== '' && (
          <Text size="sm" c="dimmed" data-aviso-corte>
            {AVISO_CORTE}
          </Text>
        )}
        {linhas.length > 0 && (
          <Paginacao
            pagina={pag.pagina}
            totalPaginas={pag.totalPaginas}
            aoMudar={pag.irPara}
            bottom={temCarrinho ? ALTURA_BARRA_CARRINHO : 0}
            itensTotais={linhas.length}
            porPagina={{
              valor: porPagina,
              opcoes: POR_PAGINA_OPCOES,
              aoMudar: setPorPagina,
            }}
          />
        )}
      </Stack>
        </>
      )}
      <BarraCarrinho quantidade={qtdCarrinho} totalCentavos={subtotalCentavos(props.itens)} aoAbrir={props.aoCarrinho} />
    </Stack>
  );
}
