import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActionIcon, Badge, Box, Button, Group, Indicator, Progress, SimpleGrid, Stack, Text, UnstyledButton,
} from '@mantine/core';
import { IconBackspace } from '@tabler/icons-react';
import { formatarReais } from '../lib/dinheiro';
import { vibrarToque } from '../lib/haptico';

/** Quadrado da tela inicial: 1 palavra, ícone grande, selo de alerta opcional. */
export function BlocoAcao(props: { rotulo: string; icone: ReactNode; destaque?: boolean; alerta?: number; emBreve?: boolean; onClick?: () => void }) {
  const { rotulo, icone, destaque, alerta, emBreve, onClick } = props;
  return (
    <Indicator label={alerta} disabled={!alerta} color="red" size={22} offset={10} zIndex={2}>
      <UnstyledButton className="ailow-bloco" data-destaque={destaque ? 'true' : 'false'} data-em-breve={emBreve ? 'true' : 'false'} disabled={emBreve} onClick={onClick} mih={104} w="100%" py="sm" px={6}>
        <Stack align="center" gap={10}>
          <Box c={destaque ? 'var(--ailow-sobre-acao)' : 'var(--ailow-marca-texto)'} lh={0}>{icone}</Box>
          <Text fw={650} fz={13} ta="center" lang="pt-BR" style={{ hyphens: 'auto', overflowWrap: 'break-word' }}>{rotulo}</Text>
          {emBreve && <Text size="xs" c="dimmed">em breve</Text>}
        </Stack>
      </UnstyledButton>
    </Indicator>
  );
}

/** Grade fixa de 3 colunas (RNF-05). */
export function GradeModulos({ children }: { children: ReactNode }) {
  return <SimpleGrid cols={3} spacing="sm">{children}</SimpleGrid>;
}

/** Valor em reais, a partir de centavos inteiros. */
export function Valor({ centavos, destaque }: { centavos: number; destaque?: boolean }) {
  return (
    <Text span fw={destaque ? 700 : 550} c={destaque ? 'var(--ailow-marca-texto)' : undefined} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {formatarReais(centavos)}
    </Text>
  );
}

/** ok (neutro) | baixo (âmbar) | zerado (vermelho). "Baixo" = ABAIXO do mínimo, como o aviso da tela inicial (RF-PRO-05). */
export function SeloEstoque({ atual, minimo }: { atual: number; minimo: number }) {
  if (atual <= 0) return <Badge color="red">Zerado</Badge>;
  if (atual < minimo) return <Badge color="ambar">Baixo · {atual}</Badge>;
  return <Badge color="gray" variant="light">{atual} em estoque</Badge>;
}

/** Nunca tela vazia muda: diz o que vai aparecer e oferece a ação. */
export function EstadoVazio(props: { titulo: string; texto: string; acao?: string; onAcao?: () => void }) {
  return (
    <Stack align="center" gap="xs" py="xl" className="ailow-cartao" px="md">
      <Text fw={650}>{props.titulo}</Text>
      <Text c="dimmed" ta="center" size="sm">{props.texto}</Text>
      {props.acao && <Button onClick={props.onAcao}>{props.acao}</Button>}
    </Stack>
  );
}

/**
 * Teclado numérico do PIN no padrão do Ailow Pulse (D-V1): 4 pontos na cor de ação, teclas de 64 px com espaçamento 10,
 * linha de `situacao` com altura reservada (mensagem sem empurrar o teclado) e teclado físico (dígitos e Backspace).
 */
export function TecladoPin(props: { onCompleto: (pin: string) => void; desabilitado?: boolean; situacao?: string }) {
  const { onCompleto, desabilitado } = props;
  const [pin, setPin] = useState('');
  const pinRef = useRef(pin);
  pinRef.current = pin;
  const tecla = (k: string) => {
    if (desabilitado) return;
    vibrarToque();
    const novo = pinRef.current + k;
    if (novo.length > 4) return;
    if (novo.length === 4) { setPin(''); onCompleto(novo); return; }
    setPin(novo);
  };
  const teclaRef = useRef(tecla);
  teclaRef.current = tecla;
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) teclaRef.current(e.key);
      else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1));
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, []);
  return (
    <Stack align="center" gap="sm" w="100%">
      <Group gap="md" role="img" aria-label={`${pin.length} de 4 dígitos`}>
        {[0, 1, 2, 3].map((i) => (
          <Box
            key={i}
            w={16}
            h={16}
            style={{
              borderRadius: '50%',
              border: '2px solid var(--ailow-acao)',
              background: i < pin.length ? 'var(--ailow-acao)' : 'transparent',
              boxShadow: i < pin.length ? '0 0 10px var(--ailow-acao)' : 'none',
            }}
          />
        ))}
      </Group>
      <Text role="status" aria-live="polite" c="red" fw={600} ta="center" mih={44} size="sm" style={{ overflowWrap: 'anywhere' }}>
        {props.situacao ?? ''}
      </Text>
      <SimpleGrid cols={3} spacing={10} w="100%" maw={320}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'].map((k) =>
          k === '' ? <span key="vazio" /> : k === '<' ? (
            <ActionIcon key={k} h={64} w="100%" variant="default" className="ailow-bloco" aria-label="Apagar" disabled={desabilitado || pin.length === 0} onClick={() => setPin((p) => p.slice(0, -1))}>
              <IconBackspace stroke={1.75} aria-hidden />
            </ActionIcon>
          ) : (
            <Button key={k} h={64} variant="default" className="ailow-bloco" fz={26} fw={600} disabled={desabilitado} onClick={() => tecla(k)}>{k}</Button>
          ),
        )}
      </SimpleGrid>
    </Stack>
  );
}

/** Carrinho: itens, quantidade e total em centavos. */
export interface ItemCarrinho {
  codigo: string;
  nome: string;
  detalhe: string;
  /** Opcional (VN-A5): "Tamanho: M · Cor: Vermelho" com rótulos; sem isto vale o `detalhe`. */
  caracteristicas?: { rotulo: string; valor: string }[];
  precoCentavos: number;
  qtd: number;
}
export function Carrinho(props: { itens: ItemCarrinho[]; onMudar: (codigo: string, delta: number) => void }) {
  const total = props.itens.reduce((a, i) => a + i.precoCentavos * i.qtd, 0);
  if (props.itens.length === 0) {
    return <EstadoVazio titulo="Carrinho vazio" texto="Escaneie uma peça para começar." />;
  }
  return (
    <Stack gap="lg" p="md" className="ailow-cartao">
      {props.itens.map((i) => (
        <Stack
          key={i.codigo}
          gap="sm"
          pb="md"
          style={{ borderBottom: '1px solid var(--ailow-borda)' }}
        >
          {/* Nome nunca é truncado: o vendedor precisa saber o que está no carrinho. */}
          <Text fw={700} fz="md" style={{ overflowWrap: 'anywhere' }}>{i.nome}</Text>
          {i.caracteristicas?.length ? (
            <Group gap={6} wrap="wrap" data-caracteristicas>
              {i.caracteristicas.map((c, n) => (
                <Group key={c.rotulo} gap={6} wrap="nowrap" data-caracteristica={c.rotulo}>
                  {n > 0 ? <Text size="sm" c="dimmed" aria-hidden>·</Text> : null}
                  <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
                    <Text span c="dimmed" inherit>{c.rotulo}:</Text>{' '}
                    <Text span fw={600} inherit>{c.valor}</Text>
                  </Text>
                </Group>
              ))}
            </Group>
          ) : (
            <Text size="sm" c="dimmed">{i.detalhe}</Text>
          )}
          <Group justify="space-between" align="center" wrap="wrap" gap="sm">
            <Group gap={8} wrap="nowrap">
              <ActionIcon variant="default" size={48} aria-label={`Menos ${i.nome}`} onClick={() => props.onMudar(i.codigo, -1)}>−</ActionIcon>
              <Text w={36} ta="center" fw={700} fz="lg">{i.qtd}</Text>
              <ActionIcon variant="default" size={48} aria-label={`Mais ${i.nome}`} onClick={() => props.onMudar(i.codigo, 1)}>+</ActionIcon>
            </Group>
            <Stack gap={2} align="flex-end">
              <Text size="sm" c="dimmed">{i.qtd} × <Valor centavos={i.precoCentavos} /></Text>
              <Text fw={650}><Valor centavos={i.precoCentavos * i.qtd} /></Text>
            </Stack>
          </Group>
        </Stack>
      ))}
      <Group justify="space-between" pt="xs" style={{ borderTop: '2px solid var(--ailow-borda)' }}>
        <Text fz="lg" fw={700}>Total</Text>
        <Text fz="xl" fw={700}><Valor centavos={total} destaque /></Text>
      </Group>
    </Stack>
  );
}

/** Etapas: uma decisão por tela. No celular mostra "Passo N de M" + barra (cabe em 360 px). */
export function Etapas(props: { passos: { titulo: string; conteudo: ReactNode }[] }) {
  const [ativo, setAtivo] = useState(0);
  const total = props.passos.length;
  const ultimo = ativo === total - 1;
  return (
    <Stack gap="sm" p="md" className="ailow-cartao">
      <Group justify="space-between" gap="xs">
        <Text fw={650}>{props.passos[ativo].titulo}</Text>
        <Text size="sm" c="dimmed">Passo {ativo + 1} de {total}</Text>
      </Group>
      <Progress value={((ativo + 1) / total) * 100} size="sm" aria-label={`Passo ${ativo + 1} de ${total}`} />
      <Box py="sm">{props.passos[ativo].conteudo}</Box>
      <Group grow>
        <Button variant="default" disabled={ativo === 0} onClick={() => setAtivo(ativo - 1)}>Voltar</Button>
        <Button onClick={() => setAtivo(ultimo ? 0 : ativo + 1)}>{ultimo ? 'Salvar' : 'Continuar'}</Button>
      </Group>
    </Stack>
  );
}
