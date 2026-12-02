import { useMemo, useState } from 'react';
import { SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import { chaveCor, type Produto } from '@ailow/shared';
import { categoriasDosProdutos } from '../produtos/catalogo-categorias';
import { amostraDaCor } from '../produtos/grade';
import type { PecaDoCard } from '../vendas/CartaoPecaVenda';
import { chaveIconeCategoria, resumoEstoqueProduto } from '../vendas/icone-categoria';
import { ICONES, Opcao } from '../vendas/WizardCatalogo';
import {
  type PassoCatalogo,
  type PassoEixo,
  eixosDoProduto,
  opcoesDoEixo,
  passoAnterior,
  passosEixosDoProduto,
  produtosDaCategoria,
  skusFiltrados,
  tituloDoEixo,
} from '../vendas/wizard-catalogo';
import { custoDoSku, pecaDoPedido, produtoSelecionavel } from './pedido-pecas';

/**
 * Catálogo do Novo pedido (S29 · A7): o mesmo caminho da Nova venda (categoria > produto > um passo por eixo), com os
 * mesmos cartões (`Opcao`) e a mesma navegação (funções de `wizard-catalogo`), mas SEM o filtro de estoque da venda:
 * o que está zerado é justamente o que se compra. O valor dos cartões é o custo. Escolher a variação entrega a peça e
 * recomeça na categoria.
 */
export function CatalogoPedido(props: {
  produtos: readonly Produto[];
  amostras: ReadonlyMap<string, string | null>;
  aoEscolher: (peca: PecaDoCard) => void;
}) {
  const [passo, setPasso] = useState<PassoCatalogo>('categoria');
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [produtoId, setProdutoId] = useState<string | null>(null);
  const [escolhas, setEscolhas] = useState<Record<string, string>>({});

  // `sel` navega (todas as variações escolhíveis); `reais` guarda o original, de onde vêm estoque e custo.
  const sel = useMemo(() => props.produtos.map(produtoSelecionavel), [props.produtos]);
  const reais = useMemo(() => new Map(props.produtos.map((p) => [p.id, p])), [props.produtos]);
  const categorias = useMemo(() => categoriasDosProdutos(props.produtos), [props.produtos]);
  const listaProdutos = useMemo(() => (categoriaId ? produtosDaCategoria(sel, categoriaId) : []), [sel, categoriaId]);
  const produto = useMemo(() => sel.find((p) => p.id === produtoId) ?? null, [sel, produtoId]);

  const eixosPassos: PassoEixo[] = useMemo(() => (produto ? passosEixosDoProduto(produto) : []), [produto]);
  const eixosMeta = useMemo(() => (produto ? eixosDoProduto(produto) : []), [produto]);
  const slugAtual = typeof passo === 'string' && passo.startsWith('eixo:') ? passo.slice('eixo:'.length) : null;
  const metaAtual = eixosMeta.find((e) => e.slug === slugAtual);
  const titulo =
    passo === 'categoria'
      ? 'Escolha a categoria'
      : passo === 'produto'
        ? 'Escolha o produto'
        : metaAtual
          ? tituloDoEixo(metaAtual.slug, metaAtual.nome)
          : 'Escolha';

  const escolhasAnteriores = useMemo(() => {
    if (!slugAtual) return {};
    const i = eixosPassos.indexOf(`eixo:${slugAtual}` as PassoEixo);
    const prev: Record<string, string> = {};
    for (const p of eixosPassos.slice(0, i)) {
      const s = p.slice('eixo:'.length);
      const v = escolhas[s];
      if (v !== undefined) prev[s] = v;
    }
    return prev;
  }, [escolhas, eixosPassos, slugAtual]);
  const opcoesFiltradas = produto && slugAtual ? opcoesDoEixo(produto, escolhasAnteriores, slugAtual) : [];

  function recomecar() {
    setPasso('categoria');
    setCategoriaId(null);
    setProdutoId(null);
    setEscolhas({});
  }

  function voltar() {
    const ant = passoAnterior(passo, eixosPassos);
    if (!ant) return;
    setPasso(ant);
    if (ant === 'categoria') {
      setCategoriaId(null);
      setProdutoId(null);
      setEscolhas({});
    } else if (ant === 'produto') {
      setProdutoId(null);
      setEscolhas({});
    } else {
      setEscolhas(escolhasAnteriores);
    }
  }

  function escolherEixo(slug: string, valor: string) {
    if (!produto) return;
    const novas = { ...escolhas, [slug]: valor };
    const i = eixosPassos.indexOf(`eixo:${slug}` as PassoEixo);
    const proximo = eixosPassos[i + 1];
    if (proximo === undefined) {
      const restante = skusFiltrados(produto, novas)[0];
      const original = restante ? reais.get(produto.id)?.skus.find((s) => s.id === restante.id) : undefined;
      const prodOriginal = reais.get(produto.id);
      if (!original || !prodOriginal) return;
      props.aoEscolher(pecaDoPedido(prodOriginal, original));
      recomecar();
      return;
    }
    setEscolhas(novas);
    setPasso(proximo);
  }

  return (
    <Stack gap="md" data-wizard-catalogo={passo}>
      <Text fw={650}>{titulo}</Text>
      {passo === 'categoria' && (
        <>
          {categorias.length === 0 && <Text c="dimmed">Nenhuma categoria cadastrada.</Text>}
          <SimpleGrid cols={2} spacing="xs">
            {categorias.map((c) => (
              <Opcao
                key={c.id}
                rotulo={c.nome}
                icone={ICONES[chaveIconeCategoria(c.nome)]}
                onClick={() => {
                  setCategoriaId(c.id);
                  setPasso('produto');
                }}
              />
            ))}
          </SimpleGrid>
        </>
      )}
      {passo === 'produto' && (
        <>
          {listaProdutos.length === 0 && <Text c="dimmed">Nenhum produto nesta categoria.</Text>}
          <SimpleGrid cols={2} spacing="xs">
            {listaProdutos.map((p) => {
              const original = reais.get(p.id) ?? p;
              const resumo = resumoEstoqueProduto(original);
              const custo = original.custo_centavos;
              return (
                <Opcao
                  key={p.id}
                  rotulo={p.nome}
                  precoCentavos={custo}
                  estoque={resumo.estoque}
                  estoqueMinimo={resumo.estoqueMinimo}
                  baixo={resumo.baixo}
                  onClick={() => {
                    setProdutoId(p.id);
                    setEscolhas({});
                    setPasso(passosEixosDoProduto(p)[0] ?? 'eixo:tamanho');
                  }}
                />
              );
            })}
          </SimpleGrid>
        </>
      )}
      {slugAtual && produto && (
        <Stack gap="xs">
          {opcoesFiltradas.map((valor) => {
            const amostra = slugAtual === 'cor' ? (props.amostras.get(chaveCor(valor)) ?? amostraDaCor(valor)) : null;
            const ultimo = eixosPassos.indexOf(`eixo:${slugAtual}` as PassoEixo) === eixosPassos.length - 1;
            const original = ultimo ? skusFiltrados(produto, { ...escolhasAnteriores, [slugAtual]: valor })[0] : undefined;
            const prodOriginal = reais.get(produto.id);
            const sku = original ? prodOriginal?.skus.find((s) => s.id === original.id) : undefined;
            return (
              <Opcao
                key={valor}
                rotulo={valor}
                detalhe={sku?.codigo}
                amostra={amostra}
                precoCentavos={sku && prodOriginal ? custoDoSku(prodOriginal, sku) : undefined}
                estoque={sku?.estoque}
                estoqueMinimo={sku?.estoque_minimo}
                baixo={sku?.estoque_minimo !== undefined && sku.estoque < sku.estoque_minimo ? true : undefined}
                onClick={() => escolherEixo(slugAtual, valor)}
              />
            );
          })}
        </Stack>
      )}
      {passo !== 'categoria' && (
        <UnstyledButton onClick={voltar} mih={48} px="sm" style={{ alignSelf: 'flex-start' }}>
          <Text c="dimmed" fw={600}>
            Voltar um nível
          </Text>
        </UnstyledButton>
      )}
    </Stack>
  );
}
