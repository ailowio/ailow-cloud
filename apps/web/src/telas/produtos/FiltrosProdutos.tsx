import { useState } from 'react';
import { Box, Button, Center, Group, SegmentedControl, Stack, Text } from '@mantine/core';
import { IconFilter, IconLayoutGrid, IconList, IconX } from '@tabler/icons-react';
import type { Api } from '../../api/endpoints';
import { Modal } from '../../componentes/navegacao';
import { todasAsPaginas } from '../../lib/todas-as-paginas';
import { fecharModal } from '../config/comum';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { amostraDaCor } from './grade';
import { type FiltrosProdutos, categoriasDoFiltro, coresDoFiltro, quantosFiltros } from './filtros-produtos';

export type VisaoProdutos = 'lista' | 'catalogo';

/**
 * Alternância Lista | Catálogo, botão Filtros e os chips dos filtros ativos (cada chip tira o seu filtro).
 * S25 (A7/B8): a alternância é a mesma da Nova venda (mesmo controle, cores, ícones e tamanho); a visão só vive em
 * memória e abre em Catálogo, como lá (a preferência gravada por aparelho deixava cada um numa visão).
 */
export function BarraProdutos(props: {
  api: Api;
  visao: VisaoProdutos;
  aoMudarVisao: (v: VisaoProdutos) => void;
  filtros: FiltrosProdutos;
  aoMudarFiltros: (f: FiltrosProdutos) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const { categoria, cor } = props.filtros;
  const n = quantosFiltros(props.filtros);

  return (
    <Stack gap="xs">
      <Group gap="xs" wrap="nowrap">
        <SegmentedControl
          data-visao-produtos={props.visao}
          aria-label="Visão das peças"
          size="md"
          fullWidth
          value={props.visao}
          onChange={(v) => props.aoMudarVisao(v === 'catalogo' ? 'catalogo' : 'lista')}
          // Mantém o trilho da PR03: com ele o texto da opção marcada tem AA nos 2 temas (no tema escuro a Nova venda ainda não tem).
          className="ailow-visao"
          style={{ flex: 1 }}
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
        <Button
          h={48}
          px="sm"
          variant={n > 0 ? 'light' : 'default'}
          leftSection={<IconFilter size={20} aria-hidden />}
          aria-haspopup="dialog"
          onClick={() => setAberto(true)}
        >
          {n > 0 ? `Filtros (${n})` : 'Filtros'}
        </Button>
      </Group>

      {n > 0 && (
        <Group gap="xs" data-filtros-ativos>
          {categoria && <ChipFiltro rotulo={`Categoria: ${categoria.nome}`} aoTirar={() => props.aoMudarFiltros(cor ? { cor } : {})} />}
          {cor && <ChipFiltro rotulo={`Cor: ${cor}`} aoTirar={() => props.aoMudarFiltros(categoria ? { categoria } : {})} />}
          <Button h={44} variant="subtle" onClick={() => props.aoMudarFiltros({})}>
            Limpar filtros
          </Button>
        </Group>
      )}

      {aberto && (
        <ModalFiltros
          api={props.api}
          filtros={props.filtros}
          aoFechar={() => setAberto(false)}
          aoAplicar={(f) => {
            setAberto(false);
            props.aoMudarFiltros(f);
          }}
        />
      )}
    </Stack>
  );
}

function ChipFiltro(props: { rotulo: string; aoTirar: () => void }) {
  return (
    <Button
      h="auto"
      mih={44}
      py={6}
      radius="xl"
      variant="light"
      rightSection={<IconX size={16} aria-hidden />}
      aria-label={`Tirar filtro ${props.rotulo}`}
      onClick={props.aoTirar}
      styles={{ label: { whiteSpace: 'normal', overflowWrap: 'anywhere', textAlign: 'left' } }}
      data-chip-filtro
    >
      {props.rotulo}
    </Button>
  );
}

/**
 * Escolha única na própria UI do app (PR07; no celular o select nativo abre a lista do sistema): grupo de opções com
 * role=radio, alvo de 44 px, a marcada em cor de ação. Mais de 12 opções rolam dentro do grupo.
 */
function ListaOpcoes(props: {
  rotulo: string;
  valor: string;
  opcoes: { value: string; label: string }[];
  aoEscolher: (valor: string) => void;
  comAmostra?: boolean;
}) {
  const longa = props.opcoes.length > 12;
  return (
    <Stack gap={4}>
      <Text fw={500} size="md">
        {props.rotulo}
      </Text>
      <Group
        gap="xs"
        role="radiogroup"
        aria-label={props.rotulo}
        data-lista-opcoes={props.rotulo}
        style={longa ? { maxHeight: 176, overflowY: 'auto' } : undefined}
      >
        {props.opcoes.map((o) => {
          const marcada = o.value === props.valor;
          const amostra = props.comAmostra && o.value ? amostraDaCor(o.label) : null;
          return (
            <Button
              key={o.value || 'todas'}
              role="radio"
              aria-checked={marcada}
              h="auto"
              mih={44}
              py={6}
              radius="xl"
              variant={marcada ? 'filled' : 'default'}
              leftSection={
                amostra ? (
                  <Box
                    aria-hidden
                    w={16}
                    h={16}
                    style={{ borderRadius: '50%', background: amostra, border: '1px solid var(--mantine-color-gray-5)' }}
                  />
                ) : undefined
              }
              onClick={() => props.aoEscolher(o.value)}
              styles={{ label: { whiteSpace: 'normal', overflowWrap: 'anywhere', textAlign: 'left' } }}
            >
              {o.label}
            </Button>
          );
        })}
      </Group>
    </Stack>
  );
}

/**
 * Categoria e cor (exata, D-A7) para filtrar no servidor. As opções juntam o cadastro da empresa (só o Dono lê
 * /categorias e /opcoes-grade) com o que aparece nos produtos da 1ª página, para o Vendedor também ter o que escolher.
 */
function ModalFiltros(props: {
  api: Api;
  filtros: FiltrosProdutos;
  aoFechar: () => void;
  aoAplicar: (f: FiltrosProdutos) => void;
}) {
  const { carga, tentarDeNovo } = useCarregar(() =>
    Promise.all([
      props.api.categorias('produto').catch(() => null),
      props.api.opcoesGrade().catch(() => null),
      // Todas as páginas (ADR 016): só a 1ª (200) escondia categorias e cores numa loja maior.
      todasAsPaginas(async (depois) => {
        const r = await props.api.produtos(undefined, depois);
        return { itens: r.produtos, proximo: r.proximo };
      }),
    ]).then(([c, g, p]) => ({
      categorias: categoriasDoFiltro(c?.categorias ?? null, p.itens),
      cores: coresDoFiltro(g?.cores ?? null, p.itens),
    })),
  );
  const [categoriaId, setCategoriaId] = useState(props.filtros.categoria?.id ?? '');
  const [cor, setCor] = useState(props.filtros.cor ?? '');

  return (
    <Modal opened onClose={props.aoFechar} title="Filtros" closeButtonProps={fecharModal}>
      {carga.fase === 'carregando' && <Carregando linhas={2} />}
      {carga.fase === 'erro' && <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />}
      {carga.fase === 'pronto' && (
        <Stack gap="md" data-filtros-produtos>
          <ListaOpcoes
            rotulo="Categoria"
            valor={categoriaId}
            aoEscolher={setCategoriaId}
            opcoes={[{ value: '', label: 'Todas' }, ...carga.dados.categorias.map((c) => ({ value: c.id, label: c.nome }))]}
          />
          <ListaOpcoes
            rotulo="Cor"
            valor={cor}
            aoEscolher={setCor}
            comAmostra
            opcoes={[{ value: '', label: 'Todas' }, ...carga.dados.cores.map((c) => ({ value: c, label: c }))]}
          />
          <Group gap="xs" wrap="nowrap">
            <Button h={48} variant="default" onClick={() => props.aoAplicar({})}>
              Limpar
            </Button>
            <Button
              h={48}
              style={{ flex: 1 }}
              onClick={() => {
                const c = carga.dados.categorias.find((x) => x.id === categoriaId);
                props.aoAplicar({ ...(c && { categoria: c }), ...(cor && { cor }) });
              }}
            >
              Aplicar
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
}
