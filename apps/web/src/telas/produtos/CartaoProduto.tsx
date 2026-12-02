import type { Produto } from '@ailow/shared';
import { formatarReais } from '../../lib/dinheiro';
import { CartaoPecaVenda } from '../vendas/CartaoPecaVenda';
import { resumoEstoqueProduto } from '../vendas/icone-categoria';
import { linhaDoProduto } from './modelagem';

/**
 * Cartão do produto na Lista: o mesmo card da Nova venda (S25 · A7/B8) — nome, linhas de característica, selo de
 * estoque e preço à direita. Sem stepper (Produtos não tem carrinho). Tocar abre o pop-up de detalhe do produto
 * (UXM-10); as variações ficam lá. O custo só aparece para o Dono (RF-PRO-07).
 */
export function CartaoProduto(props: { produto: Produto; dono: boolean; aoAbrir: () => void }) {
  const { produto: p } = props;
  const resumo = resumoEstoqueProduto(p);

  return (
    <CartaoPecaVenda
      peca={{
        skuId: p.id,
        codigo: `nº ${String(p.numero).padStart(4, '0')}`,
        nome: p.nome,
        detalhe: p.categoria_nome,
        caracteristicas: [
          { rotulo: 'Produto', valor: linhaDoProduto(p) },
          { rotulo: 'Variações', valor: String(p.skus.length) },
          ...(props.dono && p.custo_centavos !== undefined ? [{ rotulo: 'Custo', valor: formatarReais(p.custo_centavos) }] : []),
        ],
        precoCentavos: p.preco_centavos,
        estoque: resumo.estoque,
        estoqueMinimo: resumo.estoqueMinimo,
      }}
      qtdNoCarrinho={0}
      aoMudarQtd={() => {}}
      aoTocar={props.aoAbrir}
    />
  );
}
