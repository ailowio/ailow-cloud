import type { Venda } from '@ailow/shared';
import { textoDoComprovante } from '@ailow/shared/puro';

/** Texto do comprovante do WhatsApp montado a partir da venda; usado no Comprovante e no Detalhe da venda (D-V9/D-V11). */
export function textoDaVenda(v: Venda): string {
  return textoDoComprovante({
    numero: v.numero,
    totalCentavos: v.total_centavos,
    data: v.criado_em.slice(0, 10),
    descontoCentavos: v.desconto_centavos,
    pagamentos: v.pagamentos.map((p) => ({ forma: p.forma, valorCentavos: p.valor_centavos })),
    itens: v.itens.map((i) => ({
      nome: i.nome,
      quantidade: i.quantidade,
      tamanho: i.tamanho,
      cor: i.cor,
      totalCentavos: i.preco_unitario_centavos * i.quantidade,
    })),
  });
}
