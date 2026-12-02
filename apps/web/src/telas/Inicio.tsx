import { ActionIcon, Box, Button, Group, Indicator, Stack, Text, UnstyledButton } from '@mantine/core';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  defaultDropAnimationSideEffects,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  type DropAnimation,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  IconAlertTriangle,
  IconCash,
  IconChevronDown,
  IconChevronUp,
  IconClockHour4,
  IconGripVertical,
  IconSettings,
  IconShoppingBag,
  IconTag,
  IconTruckDelivery,
  IconUsers,
} from '@tabler/icons-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AlertaEstoque, UsuarioPublico } from '@ailow/shared';
import type { AvisoDePonto } from '@ailow/shared/puro';
import { modulosPara, ordenarModulos, type Modulo } from '../acesso/modulos';
import type { Api } from '../api/endpoints';
import { BlocoAcao, GradeModulos, SeloEstoque } from '../componentes';
import { Moldura } from './Moldura';
import { rotuloDoIconeComAviso, useAvisoDePonto } from './pessoas/aviso-ponto';
import { resumoDeRestantes, tituloDoAlerta } from './produtos/rotulos';

const ICONES: Record<Modulo['id'], React.ReactNode> = {
  vendas: <IconShoppingBag size={32} aria-hidden />,
  produtos: <IconTag size={32} aria-hidden />,
  compras: <IconTruckDelivery size={32} aria-hidden />,
  clientes: <IconUsers size={32} aria-hidden />,
  financeiro: <IconCash size={32} aria-hidden />,
  pessoas: <IconClockHour4 size={32} aria-hidden />,
  configuracoes: <IconSettings size={32} aria-hidden />,
};

const ITENS_NO_AVISO = 3;

/** D-A1: toque longo no bloco inteiro antes de arrastar (@dnd-kit/core PointerSensor). */
export const TOQUE_LONGO_MS = 500;
export const TOLERANCIA_ARRASTE_PX = 5;

/** Pouso suave após soltar (evita o "snap" seco do layout). */
export const TRANSICAO_POUSO_MODULO = 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)';

const dropAnimation: DropAnimation = {
  duration: 320,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  sideEffects: defaultDropAnimationSideEffects({
    styles: { active: { opacity: '0.35' } },
  }),
};

interface Alertas {
  total: number;
  itens: AlertaEstoque[];
}

function useAlertasDeEstoque(api: Api | undefined, dono: boolean): Alertas | null {
  const [alertas, setAlertas] = useState<Alertas | null>(null);
  useEffect(() => {
    if (!api || !dono) return;
    let ativo = true;
    api
      .alertasEstoque()
      .then((r) => ativo && setAlertas(r))
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [api, dono]);
  return alertas;
}

/** PR06: uma linha estreita, recolhida por padrão; ao tocar abre os itens (nome, tamanho · cor, selo) e "Ver produtos". */
function AvisoAbaixoDoMinimo(props: { alertas: Alertas; restantes: string | null; aoVerProdutos: () => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Box data-aviso-minimo className="ailow-cartao" style={{ borderColor: 'var(--mantine-color-red-6)' }}>
      <UnstyledButton
        w="100%"
        mih={48}
        px="md"
        aria-expanded={aberto}
        aria-controls="aviso-minimo-itens"
        onClick={() => setAberto((a) => !a)}
      >
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Group gap="xs" wrap="nowrap">
            <IconAlertTriangle size={20} color="var(--mantine-color-red-6)" aria-hidden />
            <Text fw={600} size="sm">
              {tituloDoAlerta(props.alertas.total)}
            </Text>
          </Group>
          {aberto ? <IconChevronUp size={20} aria-hidden /> : <IconChevronDown size={20} aria-hidden />}
        </Group>
      </UnstyledButton>
      {aberto && (
        <Stack id="aviso-minimo-itens" gap="sm" px="md" pb="md">
          {props.alertas.itens.slice(0, ITENS_NO_AVISO).map((i) => (
            <Group key={i.sku_id} justify="space-between" wrap="nowrap" gap="xs" align="flex-start">
              <Box miw={0}>
                <Text size="sm" fw={600} style={{ overflowWrap: 'anywhere' }}>
                  {i.produto}
                </Text>
                <Text size="xs" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                  {i.tamanho} · {i.cor}
                </Text>
              </Box>
              <Stack gap={2} align="flex-end" style={{ flexShrink: 0 }}>
                <SeloEstoque atual={i.estoque} minimo={i.estoque_minimo} />
                <Text size="xs" c="dimmed">
                  mínimo {i.estoque_minimo}
                </Text>
              </Stack>
            </Group>
          ))}
          {props.restantes && (
            <Text size="sm" fw={600}>
              {props.restantes}
            </Text>
          )}
          <Button h={48} color="red.9" onClick={props.aoVerProdutos}>
            Ver produtos
          </Button>
        </Stack>
      )}
    </Box>
  );
}

/**
 * Bloco inteiro é a área de arraste (D-A1): toque longo 500 ms / 5 px.
 * Alça visual só no foco (teclado); aria-label sem o rótulo do módulo (Playwright substring).
 * Depois de arrastar, o click não abre o módulo.
 */
function ModuloArrastavel(props: {
  id: Modulo['id'];
  children: ReactNode;
  arrastando: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useSortable({ id: props.id });
  const bloqueiaClick = useRef(false);
  useEffect(() => {
    if (isDragging) bloqueiaClick.current = true;
  }, [isDragging]);

  return (
    <Box
      ref={setNodeRef}
      pos="relative"
      data-modulo={props.id}
      className="ailow-modulo-dnd"
      {...attributes}
      {...listeners}
      role="group"
      onClickCapture={(e) => {
        if (bloqueiaClick.current || isDragging) {
          e.preventDefault();
          e.stopPropagation();
          bloqueiaClick.current = false;
        }
      }}
      style={{
        transform: CSS.Transform.toString(transform),
        transition: isDragging ? undefined : TRANSICAO_POUSO_MODULO,
        opacity: isDragging ? 0.35 : 1,
        zIndex: isDragging ? 2 : undefined,
        cursor: props.arrastando || isDragging ? 'grabbing' : 'grab',
        touchAction: 'none',
        userSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      <ActionIcon
        className="ailow-reordenar"
        variant="transparent"
        size={44}
        aria-label="Arrastar para reordenar"
        data-reordenar={props.id}
        tabIndex={-1}
        style={{
          position: 'absolute',
          top: 2,
          right: 2,
          zIndex: 1,
          pointerEvents: 'none',
        }}
      >
        <IconGripVertical size={14} stroke={1.5} aria-hidden />
      </ActionIcon>
      {props.children}
    </Box>
  );
}

function BlocoModulo(props: {
  modulo: Modulo;
  indice: number;
  alertaProdutos: number;
  /** S27 (D-G8): aviso de ponto; só o ícone de Pessoas mostra. */
  avisoPonto?: AvisoDePonto;
  aoAbrir: (m: Modulo['id']) => void;
}) {
  const { modulo: m, indice: i } = props;
  const bloco = (
    <BlocoAcao
      rotulo={m.rotulo}
      icone={ICONES[m.id]}
      destaque={i === 0}
      alerta={m.id === 'produtos' && props.alertaProdutos > 0 ? props.alertaProdutos : undefined}
      emBreve={!m.pronto}
      onClick={() => props.aoAbrir(m.id)}
    />
  );
  const aviso = m.id === 'pessoas' && props.avisoPonto && props.avisoPonto !== 'nenhum' ? props.avisoPonto : null;
  if (!aviso) return bloco;
  // Selo "!" (SU2; red.9: texto branco com contraste AA). O "!" é decorativo (aria-hidden): o grupo dá o nome
  // acessível sem mudar o do botão ("Pessoas") e o leitor não repete "exclamação".
  return (
    <Box role="group" aria-label={rotuloDoIconeComAviso(aviso)} data-aviso-ponto={aviso}>
      <Indicator
        label={<span aria-hidden="true">!</span>}
        color="red.9"
        size={22}
        offset={10}
        zIndex={2}
        withBorder
      >
        {bloco}
      </Indicator>
    </Box>
  );
}

/** Tela inicial: grade de 3 colunas com os módulos do perfil (RNF-05). Ordem arrastável (ADR 018). */
export function Inicio(props: {
  usuario: UsuarioPublico;
  api?: Api;
  aoAbrir: (m: Modulo['id']) => void;
  /** Atalho: Produtos já na aba "Abaixo do mínimo" (PR06). */
  aoVerAbaixoDoMinimo?: () => void;
}) {
  const base = useMemo(() => modulosPara(props.usuario.perfil), [props.usuario.perfil]);
  const [modulos, setModulos] = useState(base);
  const [arrastandoId, setArrastandoId] = useState<Modulo['id'] | null>(null);
  const alertas = useAlertasDeEstoque(props.api, props.usuario.perfil === 'dono');
  const avisoPonto = useAvisoDePonto(props.api);
  const total = alertas?.total ?? 0;
  const restantes = alertas ? resumoDeRestantes(total, Math.min(ITENS_NO_AVISO, alertas.itens.length)) : null;

  useEffect(() => {
    setModulos(base);
    if (!props.api) return;
    let ativo = true;
    props.api
      .preferenciasUi()
      .then((r) => {
        if (ativo) setModulos(ordenarModulos(base, r.modulos_ordem));
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [base, props.api]);

  // PointerSensor cobre mouse + touch (pointer events); TouchSensor à parte dobraria o ativador.
  // Delay+tolerance: doc @dnd-kit/core 6.x DelayConstraint.
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { delay: TOQUE_LONGO_MS, tolerance: TOLERANCIA_ARRASTE_PX },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const persistir = useCallback(
    (ids: Modulo['id'][]) => {
      if (!props.api) return;
      void props.api.salvarPreferenciasUi({ chave: 'modulos_ordem', valor: ids }).catch(() => {});
    },
    [props.api],
  );

  function aoPegar(evento: DragStartEvent) {
    setArrastandoId(String(evento.active.id) as Modulo['id']);
  }

  function aoSoltar(evento: DragEndEvent) {
    const { active, over } = evento;
    setArrastandoId(null);
    if (!over || active.id === over.id) return;
    setModulos((atual) => {
      const de = atual.findIndex((m) => m.id === active.id);
      const para = atual.findIndex((m) => m.id === over.id);
      if (de < 0 || para < 0) return atual;
      const proximo = arrayMove(atual, de, para);
      persistir(proximo.map((m) => m.id));
      return proximo;
    });
  }

  const moduloArrastado = arrastandoId ? modulos.find((m) => m.id === arrastandoId) : undefined;
  const indiceArrastado = moduloArrastado ? modulos.findIndex((m) => m.id === arrastandoId) : -1;

  return (
    <Moldura
      titulo={`Olá, ${props.usuario.nome}`}
      subtitulo="O que vamos fazer? Segure e arraste para reordenar."
      logoEmpresa
    >
      <Stack gap="md">
        {alertas && total > 0 && (
          <AvisoAbaixoDoMinimo
            alertas={alertas}
            restantes={restantes}
            aoVerProdutos={props.aoVerAbaixoDoMinimo ?? (() => props.aoAbrir('produtos'))}
          />
        )}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={aoPegar}
          onDragEnd={aoSoltar}
          onDragCancel={() => setArrastandoId(null)}
        >
          <SortableContext items={modulos.map((m) => m.id)} strategy={rectSortingStrategy}>
            <GradeModulos>
              {modulos.map((m, i) => (
                <ModuloArrastavel key={m.id} id={m.id} arrastando={arrastandoId === m.id}>
                  <BlocoModulo modulo={m} indice={i} alertaProdutos={total} avisoPonto={avisoPonto} aoAbrir={props.aoAbrir} />
                </ModuloArrastavel>
              ))}
            </GradeModulos>
          </SortableContext>
          <DragOverlay dropAnimation={dropAnimation}>
            {moduloArrastado ? (
              <BlocoModulo
                modulo={moduloArrastado}
                indice={Math.max(0, indiceArrastado)}
                alertaProdutos={total}
                avisoPonto={avisoPonto}
                aoAbrir={() => {}}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
        {modulos.some((m) => !m.pronto) && (
          <Text size="sm" c="dimmed">
            Os módulos marcados com “em breve” chegam nas próximas versões.
          </Text>
        )}
      </Stack>
    </Moldura>
  );
}
