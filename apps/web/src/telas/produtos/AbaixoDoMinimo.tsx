import { Badge, Group, Stack, Text } from '@mantine/core';
import type { Api } from '../../api/endpoints';
import { EstadoVazio } from '../../componentes';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { caracteristicasDoSku } from '../vendas/carrinho';
import { CartaoPecaVenda } from '../vendas/CartaoPecaVenda';
import type { SkuAberto } from './SkuFolha';
import { tituloDoAlerta } from './rotulos';

export function AbaixoDoMinimo(props: { api: Api; aoAbrir: (s: SkuAberto) => void }) {
  const { carga, tentarDeNovo } = useCarregar(() => props.api.alertasEstoque());
  if (carga.fase === 'carregando') return <Carregando />;
  if (carga.fase === 'erro') return <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />;
  const { total, itens } = carga.dados;
  if (total === 0) {
    return <EstadoVazio titulo="Tudo certo" texto="Nenhuma peça está abaixo do mínimo que você definiu." />;
  }
  return (
    <Stack gap="sm">
      <Group gap="xs">
        <Badge color="red" size="lg">
          {tituloDoAlerta(total)}
        </Badge>
      </Group>
      {itens.map((i) => (
        // Mesmo card da Nova venda (S16 · B4 · D-G16): sem preço e sem stepper; o selo mostra o saldo e a linha "Mínimo", o alvo.
        <CartaoPecaVenda
          key={i.sku_id}
          peca={{
            skuId: i.sku_id,
            codigo: i.codigo,
            nome: i.produto,
            detalhe: `${i.tamanho} · ${i.cor}`,
            caracteristicas: [
              ...caracteristicasDoSku({ tamanho: i.tamanho, cor: i.cor }),
              { rotulo: 'Mínimo', valor: String(i.estoque_minimo) },
            ],
            estoque: i.estoque,
            estoqueMinimo: i.estoque_minimo,
          }}
          qtdNoCarrinho={0}
          aoMudarQtd={() => {}}
          aoTocar={() =>
            props.aoAbrir({ id: i.sku_id, codigo: i.codigo, produto: i.produto, tamanho: i.tamanho, cor: i.cor, estoque: i.estoque, estoque_minimo: i.estoque_minimo })
          }
        />
      ))}
      {total > itens.length && <Text size="sm" c="dimmed">Mostrando os {itens.length} mais urgentes de {total}.</Text>}
    </Stack>
  );
}
