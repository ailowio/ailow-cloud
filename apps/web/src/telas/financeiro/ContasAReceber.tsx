import { useMemo, useState } from 'react';
import { ActionIcon, Badge, Group, SegmentedControl, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { IconChevronLeft, IconChevronRight, IconSearch } from '@tabler/icons-react';
import type { ContaAPagar } from '@ailow/shared';
import type { Api } from '../../api/endpoints';
import { EstadoVazio, Valor } from '../../componentes';
import { Paginacao, usePaginacao } from '../../componentes/Paginacao';
import { filtrarPorBusca } from '../../lib/busca';
import { ITENS_POR_PAGINA, camposDaConta } from '../../lib/campos-busca-listas';
import { deslocarPeriodo, formatarData, hojeEmSaoPaulo, rotuloDoPeriodo } from '../../lib/datas';
import { useTextoComEspera } from '../../lib/useBuscaNoServidor';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { ContasAPagar } from './ContasAPagar';
import { DetalheConta } from './DetalheConta';
import { rotuloForma, tituloDaConta } from './rotulos';

type Visao = 'abertas' | 'recebidas';
const SEM_CONTAS: ContaAPagar[] = [];

/**
 * S22 · E4 (D-G9): Contas a receber em 2 visões. "A receber" = as abertas de sempre (manuais e vendas a prazo);
 * "Recebidas" = o que já entrou no caixa no mês, vendas à vista inclusive. O total "a receber" é só o das abertas.
 */
export function ContasAReceber({ api, aoNovaReceita }: { api: Api; aoNovaReceita: () => void }) {
  const [visao, setVisao] = useState<Visao>('abertas');
  return (
    <Stack gap="lg">
      <SegmentedControl
        fullWidth
        size="lg"
        value={visao}
        onChange={(v) => setVisao(v as Visao)}
        aria-label="Visão das contas a receber"
        data={[
          { label: 'A receber', value: 'abertas' },
          { label: 'Recebidas', value: 'recebidas' },
        ]}
      />
      {visao === 'abertas' ? (
        <ContasAPagar api={api} lado="receber" aoNovaDespesa={aoNovaReceita} />
      ) : (
        <Recebidas api={api} />
      )}
    </Stack>
  );
}

/** Mês de `data` (omitida = mês de hoje, definido pelo servidor). Trocar de mês remonta a lista (nova busca). */
function Recebidas({ api }: { api: Api }) {
  const [data, setData] = useState<string | undefined>(undefined);
  return <RecebidasDoMes key={data ?? 'atual'} api={api} data={data} aoMudarMes={setData} />;
}

function RecebidasDoMes({ api, data, aoMudarMes }: { api: Api; data: string | undefined; aoMudarMes: (d: string) => void }) {
  const { carga, tentarDeNovo } = useCarregar(() => api.contasAReceber({ situacao: 'recebidas', data }));
  const [vendo, setVendo] = useState<ContaAPagar | null>(null);
  const [texto, setTexto] = useState('');
  const busca = useTextoComEspera(texto);
  const todas = carga.fase === 'pronto' ? carga.dados.contas : SEM_CONTAS;
  const filtradas = useMemo(
    () => filtrarPorBusca(todas, busca, (c) => camposDaConta({ ...c, descricao: tituloDaConta(c) }, 'recebida')),
    [todas, busca],
  );
  const pag = usePaginacao(filtradas, ITENS_POR_PAGINA);

  if (carga.fase === 'carregando') return <Carregando />;
  if (carga.fase === 'erro') return <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />;

  const { contas, hoje, de } = carga.dados;
  const mes = de ?? `${hoje.slice(0, 8)}01`;
  const proximo = deslocarPeriodo('mes', mes, 1);
  const noFuturo = proximo.slice(0, 7) > hoje.slice(0, 7);
  const total = contas.reduce((soma, c) => soma + c.valor_centavos, 0);

  return (
    <Stack gap="lg">
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <ActionIcon variant="default" size={48} aria-label="Mês anterior" onClick={() => aoMudarMes(deslocarPeriodo('mes', mes, -1))}>
          <IconChevronLeft />
        </ActionIcon>
        <Text fw={700} fz="lg" ta="center" aria-live="polite" data-mes-recebidas>
          {rotuloDoPeriodo('mes', mes)}
        </Text>
        <ActionIcon variant="default" size={48} aria-label="Mês seguinte" disabled={noFuturo} onClick={() => aoMudarMes(proximo)}>
          <IconChevronRight />
        </ActionIcon>
      </Group>

      <Stack gap={2} p="md" className="ailow-cartao">
        <Text c="dimmed">
          Total recebido ({contas.length} {contas.length === 1 ? 'entrada' : 'entradas'})
        </Text>
        <Text fz={28} fw={700} data-total-recebido>
          <Valor centavos={total} destaque />
        </Text>
      </Stack>

      {contas.length === 0 ? (
        <EstadoVazio titulo="Nada recebido neste mês" texto="Vendas à vista e receitas recebidas aparecem aqui assim que entram no caixa." />
      ) : (
        <>
          <TextInput
            size="lg"
            aria-label="Buscar recebida"
            placeholder="Venda, cliente, data ou valor"
            leftSection={<IconSearch aria-hidden />}
            autoComplete="off"
            maxLength={80}
            value={texto}
            onChange={(e) => setTexto(e.currentTarget.value)}
          />
          {filtradas.length === 0 && (
            <EstadoVazio titulo="Nada encontrado" texto="Tente outro pedaço do nome, o número da venda ou o valor (ex.: 89,90)." />
          )}
          {pag.itens.map((c) => (
            <UnstyledButton
              key={c.id}
              onClick={() => setVendo(c)}
              aria-label={`Ver detalhes: ${tituloDaConta(c)}`}
              data-conta-detalhe
              data-recebida
              className="ailow-cartao"
              p="md"
              style={{ width: '100%', textAlign: 'left', minHeight: 48 }}
            >
              <Group gap="xs" wrap="nowrap" align="center" justify="space-between">
                <Stack gap="xs" style={{ minWidth: 0, flex: 1 }}>
                  <Group gap="xs" align="flex-start" wrap="wrap">
                    <Text fw={650} fz="lg" data-conta-titulo style={{ overflowWrap: 'anywhere' }}>
                      {tituloDaConta(c)}
                    </Text>
                    <Badge color="green" variant="light" size="lg">
                      Recebida
                    </Badge>
                  </Group>
                  <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                    {c.forma_pagamento ? `${rotuloForma(c.forma_pagamento)} · ` : ''}
                    {c.pago_em ? `em ${formatarData(hojeEmSaoPaulo(new Date(c.pago_em)))}` : ''}
                  </Text>
                  <Text fz="xl">
                    <Valor centavos={c.valor_centavos} destaque />
                  </Text>
                </Stack>
                <IconChevronRight size={22} aria-hidden style={{ flexShrink: 0 }} />
              </Group>
            </UnstyledButton>
          ))}
          <Paginacao pagina={pag.pagina} totalPaginas={pag.totalPaginas} aoMudar={pag.irPara} />
        </>
      )}

      {vendo && <DetalheConta api={api} contaId={vendo.id} titulo={tituloDaConta(vendo)} aoFechar={() => setVendo(null)} />}
    </Stack>
  );
}
