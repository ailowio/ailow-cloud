import { useMemo, useState } from 'react';
import { Button, Group, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { IconAlertTriangle, IconChevronRight, IconSearch } from '@tabler/icons-react';
import type { ContaAPagar } from '@ailow/shared';
import type { Api } from '../../api/endpoints';
import { EstadoVazio, Valor } from '../../componentes';
import { Paginacao, usePaginacao } from '../../componentes/Paginacao';
import { filtrarPorBusca } from '../../lib/busca';
import { ITENS_POR_PAGINA, camposDaConta } from '../../lib/campos-busca-listas';
import { useTextoComEspera } from '../../lib/useBuscaNoServidor';
import { formatarData } from '../../lib/datas';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { DetalheConta } from './DetalheConta';
import { EstornarModal, PagarModal } from './Modais';
import { SITUACOES, rotuloParcelaDaConta, rotuloSituacao, tituloDaConta } from './rotulos';

const SEM_CONTAS: ContaAPagar[] = [];

type Lado = 'pagar' | 'receber';
const TEXTOS: Record<Lado, { vazio: string; vazioTexto: string; nova: string; total: string; baixar: string; data: string }> = {
  pagar: {
    vazio: 'Nenhuma conta a pagar',
    vazioTexto: 'Quando você lançar uma despesa que ainda não foi paga, ela aparece aqui por ordem de vencimento.',
    nova: 'Nova despesa',
    total: 'Total a pagar',
    baixar: 'Marcar como pago',
    data: 'vence em',
  },
  receber: {
    vazio: 'Nenhuma conta a receber',
    vazioTexto: 'Quando você lançar uma receita que ainda não entrou no caixa, ela aparece aqui por ordem de data.',
    nova: 'Nova receita',
    total: 'Total a receber',
    baixar: 'Marcar como recebido',
    data: 'recebe em',
  },
};

/**
 * RF-FIN-03: contas a pagar por vencimento (vencidas em destaque, hoje, próximos 7 dias) e "marcar como pago".
 * ADR 015: com `lado="receber"`, a mesma tela lista as contas a receber (receitas em aberto) e dá baixa no recebimento.
 */
export function ContasAPagar({ api, aoNovaDespesa, lado = 'pagar' }: { api: Api; aoNovaDespesa: () => void; lado?: Lado }) {
  const t = TEXTOS[lado];
  const { carga, recarregar, tentarDeNovo } = useCarregar(() => (lado === 'receber' ? api.contasAReceber() : api.contasAPagar()));
  const [pagando, setPagando] = useState<ContaAPagar | null>(null);
  const [cancelando, setCancelando] = useState<ContaAPagar | null>(null);
  const [vendo, setVendo] = useState<ContaAPagar | null>(null);
  const [texto, setTexto] = useState('');
  const busca = useTextoComEspera(texto);
  // A API entrega todas as contas em aberto (sem corte): busca ampla e paginação no cliente.
  const todas = carga.fase === 'pronto' ? carga.dados.contas : SEM_CONTAS;
  const filtradas = useMemo(
    () => filtrarPorBusca(todas, busca, (c) => camposDaConta({ ...c, descricao: tituloDaConta(c) }, rotuloSituacao(c.situacao))),
    [todas, busca],
  );
  const pag = usePaginacao(filtradas, ITENS_POR_PAGINA);

  // Fecha o modal e busca de novo: se a conta mudou por outro lado (409), a lista já reflete.
  const fechar = () => {
    setPagando(null);
    setCancelando(null);
    void recarregar();
  };

  if (carga.fase === 'carregando') return <Carregando />;
  if (carga.fase === 'erro') return <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />;

  const { contas } = carga.dados;
  if (contas.length === 0) {
    return (
      <EstadoVazio titulo={t.vazio} texto={t.vazioTexto} acao={t.nova} onAcao={aoNovaDespesa} />
    );
  }

  const total = contas.reduce((soma, c) => soma + c.valor_centavos, 0);
  return (
    <Stack gap="lg">
      <Stack gap={2} p="md" className="ailow-cartao">
        <Text c="dimmed">
          {t.total} ({contas.length} {contas.length === 1 ? 'conta' : 'contas'})
        </Text>
        <Text fz={28} fw={700}>
          <Valor centavos={total} destaque />
        </Text>
      </Stack>

      <TextInput
        size="lg"
        aria-label="Buscar conta"
        placeholder="Descrição, categoria, vencimento ou valor"
        leftSection={<IconSearch aria-hidden />}
        autoComplete="off"
        maxLength={80}
        value={texto}
        onChange={(e) => setTexto(e.currentTarget.value)}
      />
      {filtradas.length === 0 && (
        <EstadoVazio titulo="Nenhuma conta encontrada" texto="Tente outro pedaço da descrição, a data (ex.: 05/12) ou o valor (ex.: 250,00)." />
      )}

      {SITUACOES.map((situacao) => {
        const doGrupo = pag.itens.filter((c) => c.situacao === situacao);
        if (doGrupo.length === 0) return null;
        return (
          <Stack key={situacao} gap="sm" component="section" aria-label={rotuloSituacao(situacao)}>
            <Group gap={6} wrap="nowrap">
              {situacao === 'vencida' && <IconAlertTriangle size={20} color="var(--mantine-color-red-6)" aria-hidden />}
              <Text fw={700} fz="lg" c={situacao === 'vencida' ? 'red' : undefined}>
                {rotuloSituacao(situacao)} ({doGrupo.length})
              </Text>
            </Group>
            {doGrupo.map((c) => (
              <Stack key={c.id} gap="xs" p="md" className="ailow-cartao">
                {/* S21 · E2/E3: tocar na parcela abre o detalhe do pedido/venda (ou da própria conta). */}
                <UnstyledButton
                  onClick={() => setVendo(c)}
                  aria-label={`Ver detalhes: ${tituloDaConta(c)}`}
                  data-conta-detalhe
                  style={{ width: '100%', textAlign: 'left', minHeight: 48 }}
                >
                  <Group gap="xs" wrap="nowrap" align="center" justify="space-between">
                    <Stack gap="xs" style={{ minWidth: 0, flex: 1 }}>
                      <Text fw={650} fz="lg" data-conta-titulo style={{ overflowWrap: 'anywhere' }}>
                        {tituloDaConta(c)}
                      </Text>
                      <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                        {c.categoria ? `${c.categoria} · ` : ''}
                        {rotuloParcelaDaConta(c) ? `${rotuloParcelaDaConta(c)} · ` : ''}
                        {t.data} {formatarData(c.vencimento)}
                      </Text>
                      <Text fz="xl">
                        <Valor centavos={c.valor_centavos} destaque />
                      </Text>
                    </Stack>
                    <IconChevronRight size={22} aria-hidden style={{ flexShrink: 0 }} />
                  </Group>
                </UnstyledButton>
                <Button h={48} onClick={() => setPagando(c)}>
                  {t.baixar}
                </Button>
                <Button h={48} variant="default" onClick={() => setCancelando(c)} aria-label={`Cancelar conta ${tituloDaConta(c)}`}>
                  Cancelar conta
                </Button>
              </Stack>
            ))}
          </Stack>
        );
      })}

      <Paginacao pagina={pag.pagina} totalPaginas={pag.totalPaginas} aoMudar={pag.irPara} />

      {vendo && <DetalheConta api={api} contaId={vendo.id} titulo={tituloDaConta(vendo)} aoFechar={() => setVendo(null)} />}
      {pagando && <PagarModal api={api} conta={pagando} recebimento={lado === 'receber'} aoFechar={fechar} aoPago={fechar} />}
      {cancelando && (
        <EstornarModal
          api={api}
          titulo="Cancelar esta conta?"
          alvo={{ id: cancelando.id, descricao: tituloDaConta(cancelando), valor_centavos: cancelando.valor_centavos }}
          aoFechar={fechar}
          aoEstornado={fechar}
        />
      )}
    </Stack>
  );
}
