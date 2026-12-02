import { useState } from 'react';
import { ActionIcon, Alert, Box, Button, Select, Stack, Text, TextInput } from '@mantine/core';
import { IconAlertTriangle, IconChevronDown, IconChevronUp, IconMinus, IconPlus } from '@tabler/icons-react';
import { formatarReais } from '../../lib/dinheiro';
import { CampoDinheiro } from './CampoDinheiro';
import { type FiltroVariacoes, filtrarVariacoes, opcoesDeFiltro, quantasComCustoProprio, rotuloVariacao } from './custo-variacao';
import type { Combinacao } from './grade';
import { ajustarMarkupBps, bpsParaTexto, markupBpsDoPreco, mascaraCentavos, percentualParaBps, precoPorMarkup } from './valores-produto';

/** Passo "Quanto custou?": custo em destaque e o fornecedor (opcional), só o que é do custo. */
export function PassoCusto(props: {
  custo: number | null;
  aoMudarCusto: (c: number | null) => void;
  fornecedor: string;
  aoMudarFornecedor: (f: string) => void;
  /** PR15 / D-P2: variações da grade e o custo próprio de cada uma (chave = chaveSku). */
  variacoes: Combinacao[];
  custosVariacao: Record<string, number>;
  aoMudarCustoVariacao: (chave: string, centavos: number | null) => void;
}) {
  return (
    <Stack gap="lg" data-passo="custo">
      <CampoDinheiro label="Custo de cada peça" valor={props.custo} aoMudar={props.aoMudarCusto} descricao="Quanto você pagou em cada peça. Só o Dono vê." />
      <CustosPorVariacao
        geral={props.custo}
        variacoes={props.variacoes}
        custos={props.custosVariacao}
        aoMudar={props.aoMudarCustoVariacao}
      />
      <TextInput
        label="Fornecedor (opcional)"
        size="lg"
        maxLength={80}
        autoComplete="off"
        placeholder="Ex.: Fina Paixão"
        value={props.fornecedor}
        onChange={(e) => props.aoMudarFornecedor(e.currentTarget.value)}
      />
    </Stack>
  );
}

const POR_PAGINA = 20; // com 128 variações, só 20 campos por vez: a tela não trava

/**
 * "Custos diferentes por variação": abre a lista; cada variação com campo vazio usa o custo geral. Filtro por
 * tamanho e por cor + paginação curta mantêm a lista utilizável com 128 variações.
 */
function CustosPorVariacao(props: {
  geral: number | null;
  variacoes: Combinacao[];
  custos: Record<string, number>;
  aoMudar: (chave: string, centavos: number | null) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [filtro, setFiltro] = useState<FiltroVariacoes>({ tamanho: null, cor: null });
  const [mostrar, setMostrar] = useState(POR_PAGINA);
  const proprias = quantasComCustoProprio(props.custos, props.geral, props.variacoes);
  const opcoes = opcoesDeFiltro(props.variacoes);
  const filtradas = filtrarVariacoes(props.variacoes, filtro);
  const visiveis = filtradas.slice(0, mostrar);

  function filtrar(novo: FiltroVariacoes) {
    setFiltro(novo);
    setMostrar(POR_PAGINA);
  }

  return (
    <Stack gap="sm" data-custos-variacao>
      <Button
        h="auto"
        mih={48}
        py={8}
        variant={aberto ? 'filled' : 'default'}
        // O rótulo é longo: quebra em 2 linhas em vez de estourar a 360 px (S14 · B1).
        styles={{ label: { whiteSpace: 'normal', textAlign: 'center' } }}
        aria-expanded={aberto}
        onClick={() => setAberto(!aberto)}
        rightSection={aberto ? <IconChevronUp size={18} aria-hidden /> : <IconChevronDown size={18} aria-hidden />}
      >
        Custos diferentes por variação{proprias > 0 ? ` (${proprias})` : ''}
      </Button>
      {aberto && (
        <Stack gap="sm">
          <Text size="sm" c="dimmed">
            Deixe em branco para usar o custo geral{props.geral === null ? '' : ` (${mascaraCentavos(props.geral)})`}. Preço e markup continuam calculados sobre o custo geral.
          </Text>
          {(opcoes.tamanhos.length > 1 || opcoes.cores.length > 1) && (
            <Stack gap="xs">
              <Select
                label="Filtrar por tamanho"
                placeholder="Todos os tamanhos"
                autoComplete="off"
                clearable
                data={opcoes.tamanhos}
                value={filtro.tamanho}
                onChange={(v) => filtrar({ ...filtro, tamanho: v })}
              />
              <Select
                label="Filtrar por cor"
                placeholder="Todas as cores"
                autoComplete="off"
                clearable
                data={opcoes.cores}
                value={filtro.cor}
                onChange={(v) => filtrar({ ...filtro, cor: v })}
              />
            </Stack>
          )}
          <Text size="sm" c="dimmed" role="status">
            {filtradas.length} {filtradas.length === 1 ? 'variação' : 'variações'}
          </Text>
          {visiveis.map((c) => (
            <CampoDinheiro
              key={c.chave}
              opcional
              label={`Custo ${rotuloVariacao(c)}`}
              placeholder="= geral"
              valor={props.custos[c.chave] ?? null}
              aoMudar={(v) => props.aoMudar(c.chave, v)}
            />
          ))}
          {filtradas.length > mostrar && (
            <Button h={48} variant="default" onClick={() => setMostrar(mostrar + POR_PAGINA)}>
              Mostrar mais ({filtradas.length - mostrar})
            </Button>
          )}
        </Stack>
      )}
    </Stack>
  );
}

const SECAO_MARKUP = 56; // largura dos botões − e + do campo de markup
const PASSO_MARKUP_BPS = 500; // os botões − e + andam de 5 em 5 pontos percentuais

/**
 * Passo "Por quanto vende?": preço em destaque e markup editável. Editar o markup recalcula o preço (sobre o
 * custo) e editar o preço recalcula o markup. Com custo zero não há base para o percentual: só vale o preço.
 */
export function PassoPreco(props: {
  custo: number;
  preco: number | null;
  markupTexto: string;
  aoMudarPreco: (preco: number | null, markupTexto: string) => void;
  aoMudarMarkup: (markupTexto: string, preco: number | null) => void;
}) {
  const semBase = props.custo <= 0;
  const bps = percentualParaBps(props.markupTexto);
  const markupInvalido = !semBase && props.markupTexto.trim() !== '' && bps === null;
  const abaixo = props.preco !== null && props.preco > 0 && props.preco < props.custo;
  const lucro = props.preco !== null && props.preco > props.custo ? props.preco - props.custo : null;

  function digitouMarkup(texto: string) {
    const limpo = texto.replace(/[^\d.,]/g, '').slice(0, 9);
    const novoBps = percentualParaBps(limpo);
    props.aoMudarMarkup(limpo, novoBps === null ? props.preco : precoPorMarkup(props.custo, novoBps));
  }

  function ajustar(delta: number) {
    const novo = ajustarMarkupBps(bps ?? 0, delta);
    props.aoMudarMarkup(bpsParaTexto(novo), precoPorMarkup(props.custo, novo));
  }

  return (
    <Stack gap="lg" data-passo="preco">
      <CampoDinheiro
        label="Preço de venda"
        valor={props.preco}
        aoMudar={(p) => {
          const novo = markupBpsDoPreco(props.custo, p);
          props.aoMudarPreco(p, novo === null ? props.markupTexto : bpsParaTexto(novo));
        }}
        descricao={`Custo: ${formatarReais(props.custo)} por peça`}
      />

      <Stack gap={6}>
        <TextInput
          label="Markup"
          size="lg"
          inputContainer={(campo) => (
            <Box pos="relative">
              {campo}
              {/* S15/B3: o "%" fica colado ao número (que se alinha à direita); só o texto guardado continua sendo o número. */}
              {!semBase && (
                <Text
                  component="span"
                  aria-hidden
                  data-sufixo-markup
                  style={{ position: 'absolute', insetInlineEnd: SECAO_MARKUP + 8, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', fontWeight: 700, fontSize: 22, lineHeight: 1 }}
                >
                  %
                </Text>
              )}
            </Box>
          )}
          inputMode="decimal"
          autoComplete="off"
          disabled={semBase}
          value={semBase ? '' : props.markupTexto}
          placeholder={semBase ? '—' : '0'}
          onChange={(e) => digitouMarkup(e.currentTarget.value)}
          error={markupInvalido ? 'Escreva só números, por exemplo 80 ou 35,5.' : undefined}
          description={semBase ? 'Com custo zero não há markup: digite o preço.' : 'Ganho sobre o custo. Mude um e o outro acerta.'}
          leftSection={
            <ActionIcon variant="default" size={48} aria-label="Menos 5 pontos de markup" disabled={semBase} onClick={() => ajustar(-PASSO_MARKUP_BPS)}>
              <IconMinus aria-hidden />
            </ActionIcon>
          }
          leftSectionPointerEvents="all"
          leftSectionWidth={56}
          rightSection={
            <ActionIcon variant="default" size={48} aria-label="Mais 5 pontos de markup" disabled={semBase} onClick={() => ajustar(PASSO_MARKUP_BPS)}>
              <IconPlus aria-hidden />
            </ActionIcon>
          }
          rightSectionPointerEvents="all"
          rightSectionWidth={56}
          styles={{ input: { textAlign: 'right', paddingInlineEnd: SECAO_MARKUP + 8 + 24, fontWeight: 700, fontSize: 22 } }}
        />
      </Stack>

      {lucro !== null && (
        <Text role="status">
          Você ganha <strong>{formatarReais(lucro)}</strong> em cada peça.
        </Text>
      )}
      {abaixo && (
        <Alert color="ambar" icon={<IconAlertTriangle />} role="status">
          O preço está abaixo do custo: cada peça vendida dá prejuízo.
        </Alert>
      )}
    </Stack>
  );
}
