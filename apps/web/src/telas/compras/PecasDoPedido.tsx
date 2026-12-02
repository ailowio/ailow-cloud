import { useMemo, useState } from 'react';
import { Alert, Box, Button, Group, SegmentedControl, Stack, Text, TextInput } from '@mantine/core';
import { IconAlertCircle, IconLayoutGrid, IconList } from '@tabler/icons-react';
import { chaveCor, type Produto } from '@ailow/shared';
import type { Api } from '../../api/endpoints';
import { Valor } from '../../componentes';
import { Paginacao, usePaginacao } from '../../componentes/Paginacao';
import { AVISO_CORTE, avisoDeCorte, mesclarBusca } from '../../lib/busca-servidor';
import { reaisParaCentavos } from '../../lib/dinheiro';
import { todasAsPaginas } from '../../lib/todas-as-paginas';
import { useBuscaNoServidor, useTextoComEspera } from '../../lib/useBuscaNoServidor';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { camposDoProduto } from '../produtos/busca-produto';
import { amostraDaCor } from '../produtos/grade';
import { BarraCarrinho, type RotulosBarraCarrinho } from '../vendas/BarraCarrinho';
import { CartaoPecaVenda, type PecaDoCard } from '../vendas/CartaoPecaVenda';
import { CatalogoPedido } from './CatalogoPedido';
import type { LinhaPedido } from './pedido-passos';
import {
  acrescentarLinha,
  mudarQuantidadeLinha,
  pecaDoPedido,
  quantidadeDeItens,
  totalDasLinhasCentavos,
} from './pedido-pecas';

/** A barra é a da venda; o leitor de tela tem de dizer "pedido", não "venda". */
const ROTULOS_BARRA_PEDIDO: RotulosBarraCarrinho = {
  regiao: 'Carrinho do pedido',
  botao: (n) => `Pedido com ${n} ${n === 1 ? 'item' : 'itens'}. Abrir resumo.`,
};
const SEM_PRODUTOS: Produto[] = [];
/** Peças por página na Lista; as mesmas opções da Nova venda. */
const POR_PAGINA_OPCOES = [5, 10, 20] as const;
const POR_PAGINA_PADRAO = 5;
/** Altura aproximada da barra do carrinho (empurra a paginação sticky). */
const ALTURA_BARRA_CARRINHO = 64;
/** Altura do rodapé do assistente (`.ailow-rodape-assistente`: botão de 52 + 12/16 de respiro + borda). */
const ALTURA_RODAPE_ASSISTENTE = 81;

interface CargaPecas {
  produtos: Produto[];
  /** A busca de todas as páginas parou no teto: a Lista também pergunta ao servidor (?q=). */
  cortado: boolean;
  amostras: Map<string, string | null>;
}

/**
 * Passo "Quais peças?" do Novo pedido (S29 · D2, D3, A7): o mesmo controle Lista | Catálogo da Nova venda (Catálogo é o
 * padrão), o mesmo cartão de peça com stepper, a mesma barra do carrinho e um resumo ao tocar nela. Difere da venda só
 * onde compra difere de venda: o valor é o custo e variação sem estoque também entra.
 */
export function PecasDoPedido(props: { api: Api; linhas: LinhaPedido[]; aoMudar: (linhas: LinhaPedido[]) => void }) {
  const { carga, tentarDeNovo } = useCarregar<CargaPecas>(async () => {
    const [todas, grade] = await Promise.all([
      // Todas as páginas (ADR 016): com só a 1ª (200), uma loja maior perdia peças.
      todasAsPaginas(async (depois) => {
        const r = await props.api.produtos(undefined, depois);
        return { itens: r.produtos, proximo: r.proximo };
      }),
      props.api.opcoesGrade().catch(() => null),
    ]);
    const amostras = new Map<string, string | null>();
    if (grade) for (const c of grade.cores) amostras.set(chaveCor(c.nome), c.amostra);
    return { produtos: todas.itens, cortado: todas.cortado, amostras };
  });
  const [visao, setVisao] = useState<'lista' | 'catalogo'>('catalogo');
  const [resumo, setResumo] = useState(false);

  if (carga.fase === 'carregando') return <Carregando linhas={3} />;
  if (carga.fase === 'erro') return <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />;

  const { produtos, cortado, amostras } = carga.dados;
  const entrar = (peca: PecaDoCard) => props.aoMudar(acrescentarLinha(props.linhas, peca));
  const ajustar = (skuId: string, delta: number) => props.aoMudar(mudarQuantidadeLinha(props.linhas, skuId, delta));
  // Dentro do assistente há o rodapé fixo (Voltar/Continuar): a barra do carrinho gruda logo ACIMA dele, não por cima.
  const barra = (
    // pb: a barra tem margem inferior negativa (-16, feita para a Nova venda); sem isso ela invade o rodapé.
    <Box pos="sticky" bottom={ALTURA_RODAPE_ASSISTENTE} pb={16} style={{ zIndex: 3 }}>
      <BarraCarrinho
        quantidade={quantidadeDeItens(props.linhas)}
        totalCentavos={totalDasLinhasCentavos(props.linhas)}
        aoAbrir={() => setResumo(true)}
        rotulos={ROTULOS_BARRA_PEDIDO}
      />
    </Box>
  );

  if (resumo) {
    return (
      <ResumoDoPedido
        linhas={props.linhas}
        aoMudar={props.aoMudar}
        aoEntrar={entrar}
        aoAjustar={ajustar}
        aoVoltar={() => setResumo(false)}
      />
    );
  }

  return (
    <Stack gap="sm" role="group" aria-label="Peças do pedido; o valor de cada peça é o custo">
      <SegmentedControl
        fullWidth
        size="md"
        className="ailow-visao"
        aria-label="Visão das peças"
        value={visao}
        onChange={(v) => setVisao(v === 'lista' ? 'lista' : 'catalogo')}
        data={[
          {
            value: 'catalogo',
            label: (
              <Group gap={8} justify="center" wrap="nowrap">
                <IconLayoutGrid size={18} stroke={1.75} aria-hidden />
                <span>Catálogo</span>
              </Group>
            ),
          },
          {
            value: 'lista',
            label: (
              <Group gap={8} justify="center" wrap="nowrap">
                <IconList size={18} stroke={1.75} aria-hidden />
                <span>Lista</span>
              </Group>
            ),
          },
        ]}
      />
      <Text size="sm" c="dimmed">
        O valor de cada peça é o custo (o que você paga ao fornecedor).
      </Text>
      {visao === 'catalogo' ? (
        <CatalogoPedido produtos={produtos} amostras={amostras} aoEscolher={entrar} />
      ) : (
        <ListaPecas
          api={props.api}
          produtos={produtos}
          cortado={cortado}
          amostras={amostras}
          linhas={props.linhas}
          aoEntrar={entrar}
          aoAjustar={ajustar}
        />
      )}
      {barra}
    </Stack>
  );
}

function ListaPecas(props: {
  api: Api;
  produtos: Produto[];
  cortado: boolean;
  amostras: Map<string, string | null>;
  linhas: LinhaPedido[];
  aoEntrar: (peca: PecaDoCard) => void;
  aoAjustar: (skuId: string, delta: number) => void;
}) {
  const [busca, setBusca] = useState('');
  const [porPagina, setPorPagina] = useState(POR_PAGINA_PADRAO);
  const consulta = useTextoComEspera(busca, 250);
  const servidor = useBuscaNoServidor(
    props.cortado,
    consulta,
    async (q) => {
      const r = await props.api.produtos(q);
      return { itens: r.produtos, truncado: r.truncado };
    },
    props.produtos,
  );
  const cartoes = useMemo(() => {
    const achados =
      consulta === '' ? props.produtos : mesclarBusca(props.produtos, servidor.itens, consulta, camposDoProduto, (p) => p.id);
    return achados.flatMap((p) =>
      p.skus.map((s) => ({
        key: s.id,
        peca: pecaDoPedido(p, s),
        amostra: props.amostras.get(chaveCor(s.cor)) ?? amostraDaCor(s.cor),
      })),
    );
  }, [props.produtos, props.amostras, servidor.itens, consulta]);
  const pag = usePaginacao(cartoes, porPagina);
  const esperando = busca.trim() !== consulta;
  const temCarrinho = props.linhas.length > 0;

  return (
    <>
      {/* No celular o teclado só abre ao tocar em Buscar (sem foco automático). */}
      <TextInput
        size="lg"
        label="Buscar peça"
        placeholder="Nome, código ou preço"
        autoComplete="off"
        maxLength={80}
        value={busca}
        onChange={(e) => setBusca(e.currentTarget.value)}
      />
      {!esperando && cartoes.length === 0 && (
        <Text c="dimmed">{consulta === '' ? 'Nenhum produto cadastrado ainda.' : 'Nenhuma peça com esse texto. Confira o nome ou o código.'}</Text>
      )}
      <Stack gap="xs">
        {pag.itens.map(({ key, peca, amostra }) => (
          <CartaoPecaVenda
            key={key}
            peca={peca}
            amostra={amostra}
            qtdNoCarrinho={props.linhas.find((l) => l.sku_id === peca.skuId)?.quantidade ?? 0}
            aoTocar={() => props.aoEntrar(peca)}
            aoMudarQtd={(delta) => props.aoAjustar(peca.skuId, delta)}
          />
        ))}
        {avisoDeCorte(props.cortado, consulta, servidor.truncado) && consulta !== '' && (
          <Text size="sm" c="dimmed" data-aviso-corte>
            {AVISO_CORTE}
          </Text>
        )}
        {cartoes.length > 0 && (
          <Paginacao
            pagina={pag.pagina}
            totalPaginas={pag.totalPaginas}
            aoMudar={pag.irPara}
            bottom={ALTURA_RODAPE_ASSISTENTE + (temCarrinho ? ALTURA_BARRA_CARRINHO : 0)}
            itensTotais={cartoes.length}
            porPagina={{ valor: porPagina, opcoes: POR_PAGINA_OPCOES, aoMudar: setPorPagina }}
          />
        )}
      </Stack>
    </>
  );
}

/** Resumo do carrinho do pedido (toque na barra): os mesmos cartões, com stepper, mais o custo editável de cada peça. */
function ResumoDoPedido(props: {
  linhas: LinhaPedido[];
  aoMudar: (linhas: LinhaPedido[]) => void;
  aoEntrar: (peca: PecaDoCard) => void;
  aoAjustar: (skuId: string, delta: number) => void;
  aoVoltar: () => void;
}) {
  const total = totalDasLinhasCentavos(props.linhas);
  const mudarCusto = (skuId: string, custoTexto: string) =>
    props.aoMudar(props.linhas.map((l) => (l.sku_id === skuId ? { ...l, custoTexto } : l)));
  return (
    <Stack gap="sm" data-resumo-pedido>
      <Text fw={650}>Resumo do pedido</Text>
      {props.linhas.length === 0 && (
        <Alert color="gray" icon={<IconAlertCircle />}>
          Nenhuma peça no pedido ainda. Volte e escolha pelo Catálogo ou pela Lista.
        </Alert>
      )}
      {props.linhas.map((l) => {
        const peca = l.peca;
        return (
          <Stack key={l.sku_id} gap={4} data-linha-pedido={l.sku_id}>
            {peca ? (
              <CartaoPecaVenda
                peca={{ ...peca, precoCentavos: reaisParaCentavos(l.custoTexto) ?? undefined }}
                qtdNoCarrinho={l.quantidade}
                aoTocar={() => props.aoEntrar(peca)}
                aoMudarQtd={(delta) => props.aoAjustar(l.sku_id, delta)}
              />
            ) : (
              <Text fw={650} style={{ overflowWrap: 'anywhere' }}>
                {l.rotulo}
              </Text>
            )}
            <TextInput
              label="Custo unitário"
              size="lg"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              value={l.custoTexto}
              onChange={(e) => mudarCusto(l.sku_id, e.currentTarget.value)}
            />
          </Stack>
        );
      })}
      <Text fw={700}>
        Total <Valor centavos={total} destaque />
      </Text>
      <Button h={48} variant="default" onClick={props.aoVoltar}>
        Voltar às peças
      </Button>
    </Stack>
  );
}
