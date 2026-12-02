import type { Venda } from '@ailow/shared';
import { textoDoComprovante } from '@ailow/shared/puro';
import { hojeEmSaoPaulo } from '../../lib/datas';

/** Texto do comprovante do WhatsApp montado a partir da venda; usado no Comprovante e no Detalhe da venda (D-V9/D-V11). */
export function textoDaVenda(v: Venda): string {
  return textoDoComprovante({
    numero: v.numero,
    totalCentavos: v.total_centavos,
    // Dia da venda no fuso da loja (venda depois das 21h não pode sair com a data de amanhã do UTC).
    data: hojeEmSaoPaulo(new Date(v.criado_em)),
    descontoCentavos: v.desconto_centavos,
    pagamentos: v.pagamentos.map((p) => ({ forma: p.forma, valorCentavos: p.valor_centavos })),
    itens: v.itens.map((i) => ({
      nome: i.nome,
      quantidade: i.quantidade,
      tamanho: i.tamanho,
      cor: i.cor,
      precoUnitarioCentavos: i.preco_unitario_centavos,
      totalCentavos: i.preco_unitario_centavos * i.quantidade,
    })),
  });
}
