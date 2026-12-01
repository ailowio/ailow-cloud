import { SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import { useLocation, useNavigate } from 'react-router';
import type { Produto } from '@ailow/shared';
import { estadoDoPasso } from '../../componentes/navegacao';
import { ICONES, Opcao } from '../vendas/WizardCatalogo';
import { chaveIconeCategoria, resumoEstoqueProduto } from '../vendas/icone-categoria';
import { categoriasDosProdutos, produtosDaCategoriaAberta } from './catalogo-categorias';

/** Categoria aberta do Catálogo mora na entrada do histórico: o Voltar (seta ou sistema) recua um nível. */
export const categoriaAbertaDoHistorico = (): string | null =>
  (window.history.state as { usr?: { catalogoCategoria?: string } | null } | null)?.usr?.catalogoCategoria ?? null;

/**
 * Visão Catálogo (PR09), no padrão da Nova venda: categorias em widgets -> produtos da categoria -> detalhe.
 * Com filtro de categoria ativo, entra direto nela (não há nível acima).
 */
export function CatalogoProdutos(props: {
  produtos: readonly Produto[];
  categoriaFiltrada?: string | null;
  aoAbrir: (id: string) => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const doEstado = (location.state as { catalogoCategoria?: string } | null)?.catalogoCategoria ?? null;
  const aberta = props.categoriaFiltrada ?? doEstado;
  const produtosAbertos = aberta ? produtosDaCategoriaAberta(props.produtos, aberta) : [];

  if (aberta && produtosAbertos.length > 0) {
    return (
      <Stack gap="xs">
        {!props.categoriaFiltrada && (
          <UnstyledButton onClick={() => navigate(-1)} mih={48} px="sm" style={{ alignSelf: 'flex-start' }}>
            <Text c="dimmed" fw={600}>
              Voltar
            </Text>
          </UnstyledButton>
        )}
        <SimpleGrid cols={2} spacing="xs" data-catalogo-produtos>
          {produtosAbertos.map((p) => {
            const resumo = resumoEstoqueProduto(p);
            return (
              <Opcao
                key={p.id}
                rotulo={p.nome}
                detalhe={p.categoria_nome}
                icone={ICONES[chaveIconeCategoria(p.categoria_nome)]}
                precoCentavos={resumo.precoCentavos}
                estoque={resumo.estoque}
                estoqueMinimo={resumo.estoqueMinimo}
                baixo={resumo.baixo}
                onClick={() => props.aoAbrir(p.id)}
              />
            );
          })}
        </SimpleGrid>
      </Stack>
    );
  }

  return (
    <SimpleGrid cols={2} spacing="xs" data-catalogo-categorias>
      {categoriasDosProdutos(props.produtos).map((c) => (
        <Opcao
          key={c.id}
          rotulo={c.nome}
          detalhe={c.quantos === 1 ? '1 produto' : `${c.quantos} produtos`}
          icone={ICONES[chaveIconeCategoria(c.nome)]}
          onClick={() =>
            navigate(location.pathname + location.search, {
              state: { ...estadoDoPasso('catalogo', 1), catalogoCategoria: c.id },
            })
          }
        />
      ))}
    </SimpleGrid>
  );
}
