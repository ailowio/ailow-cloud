import { useMemo, useState } from 'react';
import { Button, Group, Stack, Text, UnstyledButton } from '@mantine/core';
import { IconReplace } from '@tabler/icons-react';
import type { Produto } from '@ailow/shared';
import type { Api } from '../../api/endpoints';
import { SeloEstoque, Valor } from '../../componentes';
import { Modal } from '../../componentes/navegacao';
import { reaisParaCentavos } from '../../lib/dinheiro';
import { todasAsPaginas } from '../../lib/todas-as-paginas';
import { fecharModal } from '../config/comum';
import { useCarregar } from '../estados';
import { CampoDinheiro } from '../produtos/CampoDinheiro';
import { CartaoPecaVenda, type PecaDoCard } from '../vendas/CartaoPecaVenda';
import { mudarCustoLinha, subtotalDaLinhaCentavos, trocarVariacaoLinha, variacoesDoProduto } from './pedido-edicao';
import type { LinhaPedido } from './pedido-passos';
import { mudarQuantidadeLinha, totalDasLinhasCentavos } from './pedido-pecas';

const SEM_PRODUTOS: Produto[] = [];

/**
 * Passo "Confira e salve" do Novo pedido (S31 · D5, D-G10): o pedido como um carrinho para o fornecedor, em lista editável.
 * Cada linha mostra o produto e a variação atual (mesmo cartão do resumo do carrinho, S29) com stepper de quantidade
 * (o "−" em 1 tira a linha, como no resumo), "Trocar variação" (outra cor/tamanho do MESMO produto), o custo unitário
 * e o subtotal; o total geral recalcula ao vivo. Trocar para uma variação que já está em outra linha soma nela.
 * As variações vêm dos produtos do catálogo; se não carregarem, a lista continua editável sem o botão de trocar.
 */
export function ConfirmarPedido(props: {
  api: Api;
  nomeFornecedor: string;
  linhas: LinhaPedido[];
  aoMudar: (linhas: LinhaPedido[]) => void;
}) {
  const { carga } = useCarregar<Produto[]>(async () => {
    const todas = await todasAsPaginas(async (depois) => {
      const r = await props.api.produtos(undefined, depois);
      return { itens: r.produtos, proximo: r.proximo };
    });
    return todas.itens;
  });
  const produtos = carga.fase === 'pronto' ? carga.dados : SEM_PRODUTOS;
  const [trocando, setTrocando] = useState<string | null>(null);
  const total = totalDasLinhasCentavos(props.linhas);

  return (
    <Stack gap="sm" data-confirmar-pedido>
      <Text fw={650} fz="lg" style={{ overflowWrap: 'anywhere' }}>
        {props.nomeFornecedor}
      </Text>
      {props.linhas.length === 0 && (
        <Text c="dimmed">Nenhuma peça no pedido. Volte e escolha as peças.</Text>
      )}
      {props.linhas.map((l) => {
        const peca = l.peca;
        const custo = reaisParaCentavos(l.custoTexto);
        const podeTrocar = variacoesDoProduto(produtos, l.sku_id) !== null;
        return (
          <Stack key={l.sku_id} gap={6} data-linha-confirmar={l.sku_id}>
            {peca ? (
              <CartaoPecaVenda
                peca={{ ...peca, precoCentavos: custo ?? undefined }}
                qtdNoCarrinho={l.quantidade}
                aoTocar={() => podeTrocar && setTrocando(l.sku_id)}
                aoMudarQtd={(delta) => props.aoMudar(mudarQuantidadeLinha(props.linhas, l.sku_id, delta))}
              />
            ) : (
              <Text fw={650} style={{ overflowWrap: 'anywhere' }}>
                {l.rotulo}
              </Text>
            )}
            {podeTrocar && (
              <Button
                variant="default"
                h={48}
                leftSection={<IconReplace size={18} aria-hidden />}
                aria-label={`Trocar variação de ${peca?.nome ?? l.rotulo}`}
                data-trocar-variacao
                onClick={() => setTrocando(l.sku_id)}
              >
                Trocar variação
              </Button>
            )}
            <CampoDinheiro
              label="Custo unitário"
              valor={custo}
              aoMudar={(c) => props.aoMudar(mudarCustoLinha(props.linhas, l.sku_id, c))}
            />
            <Text fw={650} ta="right" data-subtotal-linha>
              Subtotal <Valor centavos={subtotalDaLinhaCentavos(l)} destaque />
            </Text>
          </Stack>
        );
      })}
      <Text fw={700} fz="lg" data-total-pedido>
        Total <Valor centavos={total} destaque />
      </Text>
      <Text size="sm" c="dimmed">
        Fica como rascunho. O envio pelo WhatsApp é na ficha do pedido.
      </Text>
      {trocando !== null && (
        <TrocarVariacao
          linhas={props.linhas}
          skuId={trocando}
          opcoes={variacoesDoProduto(produtos, trocando) ?? []}
          aoEscolher={(nova) => {
            props.aoMudar(trocarVariacaoLinha(props.linhas, trocando, nova));
            setTrocando(null);
          }}
          aoFechar={() => setTrocando(null)}
        />
      )}
    </Stack>
  );
}

/** Folha com as variações do mesmo produto; marca a atual e avisa as que já estão no pedido (a troca soma nelas). */
function TrocarVariacao(props: {
  linhas: LinhaPedido[];
  skuId: string;
  opcoes: PecaDoCard[];
  aoEscolher: (peca: PecaDoCard) => void;
  aoFechar: () => void;
}) {
  const nome = props.opcoes[0]?.nome ?? '';
  const noPedido = useMemo(() => new Set(props.linhas.map((l) => l.sku_id)), [props.linhas]);
  return (
    <Modal opened onClose={props.aoFechar} title="Trocar variação" closeButtonProps={fecharModal}>
      <Stack gap="sm" data-folha-trocar>
        <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
          Toque na variação de {nome} que vai no lugar desta. Se ela já estiver no pedido, as quantidades se somam.
        </Text>
        {props.opcoes.map((o) => {
          const atual = o.skuId === props.skuId;
          const jaNoPedido = !atual && noPedido.has(o.skuId);
          return (
            <UnstyledButton
              key={o.skuId}
              className="ailow-bloco"
              data-sku-codigo={o.codigo}
              data-destaque={atual ? 'true' : 'false'}
              aria-pressed={atual}
              mih={56}
              p="sm"
              w="100%"
              aria-label={`${o.detalhe}, código ${o.codigo}${atual ? ', variação atual' : ''}${jaNoPedido ? ', já está no pedido' : ''}`}
              onClick={() => (atual ? props.aoFechar() : props.aoEscolher(o))}
            >
              <Group justify="space-between" wrap="wrap" gap="xs">
                <Stack gap={0} style={{ minWidth: 0 }}>
                  <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
                    {o.detalhe}
                  </Text>
                  <Text size="xs" c="dimmed" ff="monospace">
                    {o.codigo}
                  </Text>
                  {atual && (
                    <Text size="xs" fw={600}>
                      Variação atual
                    </Text>
                  )}
                  {jaNoPedido && (
                    <Text size="xs" c="dimmed">
                      Já está no pedido: soma
                    </Text>
                  )}
                </Stack>
                <SeloEstoque atual={o.estoque} minimo={o.estoqueMinimo ?? 0} />
              </Group>
            </UnstyledButton>
          );
        })}
      </Stack>
    </Modal>
  );
}
