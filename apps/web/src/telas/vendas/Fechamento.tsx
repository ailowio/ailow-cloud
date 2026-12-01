import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Box, Button, Paper, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { IconBan, IconCurrencyReal, IconPercentage } from '@tabler/icons-react';
import type { FormaPagamento, VendaFinalizar } from '@ailow/shared';
import { calcularFechamento, normalizarCelular, totaisDaVenda } from '@ailow/shared/puro';
import type { Api } from '../../api/endpoints';
import { Valor } from '../../componentes';
import { reaisParaCentavos } from '../../lib/dinheiro';
import { aplicarMascaraCelular, mascararDigitando } from '../../lib/mascara-celular';
import { useAcao } from '../config/comum';
import type { ItemVenda } from './carrinho';
import { textoEntraNoFinanceiroHoje } from './financeiro-hoje';
import { PagamentoVenda } from './PagamentoVenda';
import { pagamentosDaVenda, type LinhaDivisao } from './pagamento-divisao';
import { mensagemVenda } from './rotulos';

type Desconto =
  | { tipo: 'nenhum' }
  | { tipo: 'percentual'; percentual: number }
  | { tipo: 'valor'; centavos: number };

/** RF-VEN-05: celular (cria o cliente se faltar), desconto e uma ou mais formas. O Pix do caminho curto leva o total. */
export function Fechamento(props: {
  api: Api;
  itens: ItemVenda[];
  /** "Refazer venda" (ADR 014): o celular do cliente da venda cancelada já vem preenchido. */
  celularInicial?: string | null;
  aoVoltar: () => void;
  aoFinalizar: (vendaId: string) => void;
}) {
  const { pendente, rodar } = useAcao(mensagemVenda);
  const [celular, setCelular] = useState(mascararDigitando(props.celularInicial ?? ''));
  const campoCelular = useRef<HTMLInputElement>(null);
  const cursorCelular = useRef<number | null>(null);
  // A tela nasce no topo: o <main> reaproveita a rolagem do carrinho e o foco automático alinharia o campo na borda de cima.
  useLayoutEffect(() => {
    document.getElementById('conteudo')?.scrollTo(0, 0);
  }, []);
  // Depois de reformatar, devolve o cursor ao mesmo dígito (senão ele pula para o fim ao editar no meio).
  useLayoutEffect(() => {
    if (cursorCelular.current !== null && campoCelular.current) {
      campoCelular.current.setSelectionRange(cursorCelular.current, cursorCelular.current);
      cursorCelular.current = null;
    }
  });
  function mudarCelular(alvo: HTMLInputElement) {
    const r = aplicarMascaraCelular(alvo.value, alvo.selectionStart ?? alvo.value.length, celular);
    cursorCelular.current = r.cursor;
    setCelular(r.texto);
  }
  const [nome, setNome] = useState('');
  const [nomeAchado, setNomeAchado] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [modo, setModo] = useState<'nenhum' | 'percentual' | 'valor'>('nenhum');
  const [percentual, setPercentual] = useState('');
  const [descontoTexto, setDescontoTexto] = useState('');
  // D-V8: 1 forma leva o total (padrão); `linhas` só existe no modo dividido.
  const [forma, setForma] = useState<FormaPagamento | null>(null);
  const [linhas, setLinhas] = useState<LinhaDivisao[] | null>(null);

  const digitos = normalizarCelular(celular);
  useEffect(() => {
    if (!digitos) {
      setNomeAchado(null);
      return;
    }
    let ativo = true;
    setBuscando(true);
    props.api
      .clientes(digitos)
      .then((r) => {
        if (!ativo) return;
        const achado = r.clientes.find((c) => c.celular === digitos);
        setNomeAchado(achado?.nome ?? null);
      })
      .catch(() => {
        if (ativo) setNomeAchado(null);
      })
      .finally(() => {
        if (ativo) setBuscando(false);
      });
    return () => {
      ativo = false;
    };
  }, [digitos, props.api]);

  const desconto: Desconto | null =
    modo === 'nenhum'
      ? { tipo: 'nenhum' }
      : modo === 'percentual'
        ? /^\d{1,3}$/.test(percentual) && Number(percentual) <= 100
          ? { tipo: 'percentual', percentual: Number(percentual) }
          : null
        : reaisParaCentavos(descontoTexto) === null
          ? null
          : { tipo: 'valor', centavos: reaisParaCentavos(descontoTexto) as number };

  const itensCalculo = props.itens.map((i) => ({ precoCentavos: i.precoCentavos, quantidade: i.qtd }));
  const totais = desconto ? totaisDaVenda(itensCalculo, desconto) : null;
  const total = totais?.ok ? totais.totalCentavos : null;
  const pagamentos = pagamentosDaVenda(total, forma, linhas);
  const conta = totais?.ok && desconto ? calcularFechamento(itensCalculo, desconto, pagamentos.map((p) => p.valor)) : totais;
  const nomeOk = nomeAchado !== null || nome.trim().length > 0;
  const pode = !pendente && !buscando && digitos !== null && nomeOk && !!conta && conta.ok;

  async function finalizar() {
    if (!pode || !digitos || !desconto) return;
    const corpo: VendaFinalizar = {
      itens: props.itens.map((i) => ({ sku_id: i.skuId, quantidade: i.qtd })),
      cliente: nomeAchado ? { celular: digitos } : { celular: digitos, nome: nome.trim() },
      desconto,
      pagamentos: pagamentos.map((p) => ({ forma: p.forma, valor_centavos: p.valor })),
    };
    const venda = await props.api.finalizarVenda(corpo);
    props.aoFinalizar(venda.id);
  }

  const linhaFinanceiro =
    conta?.ok && pagamentos.length > 0
      ? textoEntraNoFinanceiroHoje(pagamentos.map((p) => ({ forma: p.forma, valor_centavos: p.valor })))
      : null;

  return (
    <Stack gap="md">
      <Paper withBorder p="md" radius="md" data-secao="Cliente">
        <Stack gap="md">
          <Text fw={700}>Cliente</Text>
      <TextInput size="lg" label="Celular do cliente" placeholder="(11) 91234-5678" inputMode="tel" autoFocus autoComplete="off" ref={campoCelular} value={celular} onChange={(e) => mudarCelular(e.currentTarget)} />
      {buscando && <Text c="dimmed">Procurando o cliente…</Text>}
      {nomeAchado && (
        <Text fw={650} style={{ overflowWrap: 'anywhere' }}>
          {nomeAchado}
        </Text>
      )}
      {digitos && !buscando && !nomeAchado && (
        <TextInput size="lg" label="Nome" description="Celular novo: o nome entra no cadastro junto com a venda." value={nome} onChange={(e) => setNome(e.currentTarget.value)} autoComplete="off" />
      )}
      {digitos === null && celular.trim() !== '' && <Text c="red">Celular com DDD e 9 dígitos, como (11) 91234-5678.</Text>}
        </Stack>
      </Paper>

      <Paper withBorder p="md" radius="md" data-secao="Desconto">
        <Stack gap="md">
      <Text fw={700}>Desconto</Text>
      <SimpleGrid cols={3} spacing="xs" data-desconto-modos>
        {(
          [
            ['nenhum', 'Nenhum', 'Sem desconto', IconBan],
            ['percentual', '%', 'Desconto percentual', IconPercentage],
            ['valor', 'R$', 'Desconto em reais', IconCurrencyReal],
          ] as const
        ).map(([id, rotulo, descricao, Icone]) => (
          <Button
            key={id}
            h={48}
            px={2}
            fz="sm"
            variant={modo === id ? 'filled' : 'default'}
            onClick={() => setModo(id)}
            aria-pressed={modo === id}
            title={descricao}
            aria-label={descricao}
            leftSection={<Icone size={16} stroke={1.75} aria-hidden />}
            styles={{ section: { marginInlineEnd: 4 } }}
          >
            {rotulo}
          </Button>
        ))}
      </SimpleGrid>
      {modo === 'percentual' && (
        <TextInput size="lg" label="Percentual" inputMode="numeric" autoComplete="off" value={percentual} onChange={(e) => setPercentual(e.currentTarget.value)} />
      )}
      {modo === 'valor' && (
        <TextInput size="lg" label="Desconto em reais" placeholder="10,00" inputMode="decimal" autoComplete="off" value={descontoTexto} onChange={(e) => setDescontoTexto(e.currentTarget.value)} />
      )}
      {desconto === null && <Text c="red">Desconto inválido. Use um percentual de 0 a 100 ou um valor em reais.</Text>}
      {conta && !conta.ok && conta.erro === 'desconto_acima_do_subtotal' && (
        <Text c="red">O desconto não pode passar do total da venda.</Text>
      )}

        </Stack>
      </Paper>

      <Paper withBorder p="md" radius="md" data-secao="Pagamento">
        <Stack gap="md">
          <Text fw={700}>Pagamento</Text>
          <PagamentoVenda total={total} forma={forma} linhas={linhas} aoMudarForma={setForma} aoMudarLinhas={setLinhas} />
          {linhaFinanceiro && (
            <Text data-financeiro-hoje style={{ overflowWrap: 'anywhere' }}>
              {linhaFinanceiro}
            </Text>
          )}
        </Stack>
      </Paper>
      <Box className="ailow-rodape-fixo" data-rodape-fixo>
        <Button
          h={48}
          fullWidth
          loading={pendente}
          disabled={!pode}
          onClick={() => void rodar(finalizar, 'Venda finalizada · veja no Financeiro')}
        >
          Finalizar
        </Button>
      </Box>
      <Button h={48} variant="default" onClick={props.aoVoltar}>
        Voltar ao carrinho
      </Button>
    </Stack>
  );
}
