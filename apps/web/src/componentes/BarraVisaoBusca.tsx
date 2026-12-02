import { ActionIcon, Box, Center, Group, SegmentedControl } from '@mantine/core';
import { IconFilter, IconLayoutGrid, IconList } from '@tabler/icons-react';

export type VisaoBusca = 'lista' | 'catalogo';

/**
 * SU1: a barra única da busca de peças (Nova venda e Produtos): Catálogo | Lista ocupando todo o espaço que sobra e,
 * à direita, o botão Filtros só com o ícone (nome acessível "Filtros"; com filtro ativo vira "Filtros (n)" e ganha o
 * contador). O controle segmentado e o botão têm a mesma altura; o botão tem a largura do ícone.
 */
export function BarraVisaoBusca(props: {
  visao: VisaoBusca;
  aoTrocarVisao: (v: VisaoBusca) => void;
  filtrosAtivos: number;
  aoAbrirFiltros: () => void;
}) {
  const n = props.filtrosAtivos;
  return (
    <Group gap="xs" wrap="nowrap" align="stretch">
      <SegmentedControl
        data-visao-produtos={props.visao}
        aria-label="Visão das peças"
        size="md"
        value={props.visao}
        onChange={(v) => props.aoTrocarVisao(v === 'lista' ? 'lista' : 'catalogo')}
        // Trilho e texto da opção marcada com AA nos 2 temas (S24): classe ailow-visao + cor de ação.
        className="ailow-visao"
        color="var(--ailow-acao)"
        style={{ flex: 1, minWidth: 0, '--sc-label-color': 'var(--ailow-sobre-acao)' }}
        styles={{ label: { minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' } }}
        data={[
          {
            value: 'catalogo',
            label: (
              <Center style={{ gap: 8 }}>
                <IconLayoutGrid size={18} stroke={1.75} aria-hidden />
                <span>Catálogo</span>
              </Center>
            ),
          },
          {
            value: 'lista',
            label: (
              <Center style={{ gap: 8 }}>
                <IconList size={18} stroke={1.75} aria-hidden />
                <span>Lista</span>
              </Center>
            ),
          },
        ]}
      />
      <ActionIcon
        size={48}
        variant={n > 0 ? 'light' : 'default'}
        aria-label={n > 0 ? `Filtros (${n})` : 'Filtros'}
        aria-haspopup="dialog"
        onClick={props.aoAbrirFiltros}
        style={{ height: 'auto', alignSelf: 'stretch', flexShrink: 0, position: 'relative' }}
      >
        <IconFilter size={22} aria-hidden />
        {n > 0 && (
          <Box
            aria-hidden
            data-filtros-contador
            style={{
              position: 'absolute',
              top: 2,
              right: 2,
              minWidth: 18,
              height: 18,
              padding: '0 4px',
              borderRadius: 9,
              background: 'var(--ailow-acao)',
              color: 'var(--ailow-sobre-acao)',
              fontSize: 11,
              fontWeight: 700,
              lineHeight: '18px',
              textAlign: 'center',
            }}
          >
            {n}
          </Box>
        )}
      </ActionIcon>
    </Group>
  );
}
