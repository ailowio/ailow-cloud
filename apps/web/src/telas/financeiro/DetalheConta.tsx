import { Button, Divider, Group, Stack, Text } from '@mantine/core';
import type { OrigemConta } from '@ailow/shared';
import type { Api } from '../../api/endpoints';
import { Valor } from '../../componentes';
import { Modal } from '../../componentes/navegacao';
import { formatarData, hojeEmSaoPaulo } from '../../lib/datas';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { fecharModal } from '../config/comum';
import { rotuloForma, rotuloStatusConta } from './rotulos';

type Itens = NonNullable<OrigemConta['compra']>['itens'];

const quebra = { overflowWrap: 'anywhere' } as const;
const dia = (iso: string) => formatarData(hojeEmSaoPaulo(new Date(iso)));

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
      <Text c="dimmed" size="sm">
        {rotulo}
      </Text>
      <Text size="sm" ta="right" style={quebra}>
        {children}
      </Text>
    </Group>
  );
}

function ListaItens({ itens }: { itens: Itens }) {
  return (
    <Stack gap="xs" component="ul" m={0} p={0} style={{ listStyle: 'none' }} aria-label="Itens">
      {itens.map((i) => (
        <Stack key={`${i.codigo}`} gap={2} component="li" data-origem-item>
          <Text fw={600} style={quebra}>
            {i.produto_nome}
          </Text>
          <Text size="sm" c="dimmed" style={quebra}>
            {i.cor} · {i.tamanho} · {i.quantidade} {i.quantidade === 1 ? 'unidade' : 'unidades'} ×{' '}
            <Valor centavos={i.valor_unitario_centavos} />
          </Text>
          <Text size="sm">
            Subtotal <Valor centavos={i.subtotal_centavos} />
          </Text>
        </Stack>
      ))}
    </Stack>
  );
}

function Compra({ o }: { o: NonNullable<OrigemConta['compra']> }) {
  return (
    <>
      <Stack gap={4}>
        <Linha rotulo="Fornecedor">
          <b>{o.fornecedor_nome}</b>
        </Linha>
        <Linha rotulo="Pedido">
          nº {o.numero} · {dia(o.criado_em)}
        </Linha>
        {o.recebido_em && <Linha rotulo="Recebido em">{dia(o.recebido_em)}</Linha>}
      </Stack>
      <Divider />
      <Text fw={700}>Produtos comprados</Text>
      <ListaItens itens={o.itens} />
      <Group justify="space-between">
        <Text fw={700}>Total do pedido</Text>
        <Text fw={700}>
          <Valor centavos={o.total_centavos} destaque />
        </Text>
      </Group>
      <Divider />
      <Text fw={700}>Condições: parcelas do pedido</Text>
      <Stack gap="xs" component="ul" m={0} p={0} style={{ listStyle: 'none' }} aria-label="Parcelas do pedido">
        {o.parcelas.map((p) => (
          <Stack key={p.numero} gap={2} component="li" data-origem-parcela data-atual={p.atual || undefined}>
            <Text fw={p.atual ? 700 : 500}>
              Parcela {p.numero}/{o.parcelas.length}
              {p.atual ? ' (esta)' : ''} · vence em {formatarData(p.vencimento)}
            </Text>
            <Text size="sm" c="dimmed">
              <Valor centavos={p.valor_centavos} /> · {rotuloStatusConta(p.status, 'saida')}
              {p.forma_pagamento ? ` (${rotuloForma(p.forma_pagamento)})` : ''}
            </Text>
          </Stack>
        ))}
      </Stack>
    </>
  );
}

function Venda({ o }: { o: NonNullable<OrigemConta['venda']> }) {
  return (
    <>
      <Stack gap={4}>
        <Linha rotulo="Cliente">
          <b>{o.cliente_nome ?? 'Sem cliente informado'}</b>
        </Linha>
        <Linha rotulo="Venda">
          nº {o.numero} · {dia(o.criado_em)}
        </Linha>
        {o.status === 'cancelada' && <Linha rotulo="Situação">Cancelada</Linha>}
      </Stack>
      <Divider />
      <Text fw={700}>Produtos vendidos</Text>
      <ListaItens itens={o.itens} />
      <Stack gap={4}>
        <Linha rotulo="Subtotal">
          <Valor centavos={o.subtotal_centavos} />
        </Linha>
        {o.desconto_centavos > 0 && (
          <Linha rotulo="Desconto">
            − <Valor centavos={o.desconto_centavos} />
          </Linha>
        )}
        <Group justify="space-between">
          <Text fw={700}>Total da venda</Text>
          <Text fw={700}>
            <Valor centavos={o.total_centavos} destaque />
          </Text>
        </Group>
      </Stack>
      <Divider />
      <Text fw={700}>Pagamentos</Text>
      <Stack gap={4} component="ul" m={0} p={0} style={{ listStyle: 'none' }} aria-label="Pagamentos da venda">
        {o.pagamentos.map((p, i) => (
          // A ordem do pagamento é a chave: duas parcelas na mesma forma são válidas.
          // biome-ignore lint/suspicious/noArrayIndexKey: lista fixa, sem reordenação
          <Group key={i} component="li" justify="space-between" wrap="nowrap">
            <Text size="sm">{rotuloForma(p.forma)}</Text>
            <Text size="sm">
              <Valor centavos={p.valor_centavos} />
            </Text>
          </Group>
        ))}
      </Stack>
    </>
  );
}

function Conteudo({ o }: { o: OrigemConta }) {
  const c = o.conta;
  return (
    <Stack gap="md">
      {o.compra && <Compra o={o.compra} />}
      {o.venda && <Venda o={o.venda} />}
      {!o.compra && !o.venda && (
        <Stack gap={4}>
          <Text fw={650} fz="lg" style={quebra}>
            {c.descricao ?? 'Conta'}
          </Text>
          {c.categoria && <Linha rotulo="Categoria">{c.categoria}</Linha>}
          <Linha rotulo="Vencimento">{formatarData(c.vencimento)}</Linha>
          <Linha rotulo="Valor">
            <Valor centavos={c.valor_centavos} destaque />
          </Linha>
          <Linha rotulo="Situação">
            {rotuloStatusConta(c.status, c.tipo)}
            {c.forma_pagamento ? ` (${rotuloForma(c.forma_pagamento)})` : ''}
          </Linha>
        </Stack>
      )}
    </Stack>
  );
}

/** S21 · E2/E3: o que originou a parcela em que a pessoa tocou (pedido de compra, venda ou a própria conta). */
export function DetalheConta(props: { api: Api; contaId: string; titulo: string; aoFechar: () => void }) {
  const { carga, tentarDeNovo } = useCarregar(() => props.api.origemDaConta(props.contaId));
  return (
    <Modal opened onClose={props.aoFechar} title={props.titulo} centered closeButtonProps={fecharModal}>
      <Stack gap="md" data-detalhe-conta>
        {carga.fase === 'carregando' && <Carregando />}
        {carga.fase === 'erro' && <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />}
        {carga.fase === 'pronto' && <Conteudo o={carga.dados} />}
        <Button h={48} variant="default" onClick={props.aoFechar}>
          Fechar
        </Button>
      </Stack>
    </Modal>
  );
}
