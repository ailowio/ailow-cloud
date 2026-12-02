// Regras puras de Compras (S11, RF-COM-03/04, RN-01/11). Sem Zod: o app web usa estas funções por `@ailow/shared/puro`.

import { blocosWhatsApp, negritoWhatsApp } from './whatsapp-texto.js';

const TETO_CENTAVOS = 2_000_000_000;

export type TotalPedido =
  | { ok: true; totalCentavos: number }
  | { ok: false; erro: 'sem_itens' | 'total_acima_do_limite' };

export type ParcelasOk =
  | { ok: true }
  | { ok: false; erro: 'sem_parcelas' | 'parcelas_divergem' | 'parcela_invalida' };

/** Soma dos itens do pedido (quantidade × custo), em centavos inteiros. */
export function totalDoPedido(itens: { quantidade: number; custoCentavos: number }[]): TotalPedido {
  if (itens.length === 0) return { ok: false, erro: 'sem_itens' };
  let total = 0;
  for (const i of itens) total += i.quantidade * i.custoCentavos;
  if (!Number.isSafeInteger(total) || total < 1 || total > TETO_CENTAVOS) {
    return { ok: false, erro: 'total_acima_do_limite' };
  }
  return { ok: true, totalCentavos: total };
}

/** RN-11 / RF-COM-04: a soma das parcelas tem que fechar exatamente o total do pedido. */
export function parcelasFecham(totalCentavos: number, parcelas: number[]): ParcelasOk {
  if (parcelas.length === 0) return { ok: false, erro: 'sem_parcelas' };
  if (parcelas.some((v) => !Number.isInteger(v) || v < 1)) return { ok: false, erro: 'parcela_invalida' };
  const soma = parcelas.reduce((a, v) => a + v, 0);
  if (soma !== totalCentavos) return { ok: false, erro: 'parcelas_divergem' };
  return { ok: true };
}

function reais(centavos: number): string {
  const inteiro = Math.floor(centavos / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `R$ ${inteiro},${String(centavos % 100).padStart(2, '0')}`;
}

// 📋 U+1F4CB (Unicode 6.0, 1 code point): o 🧾 U+1F9FE chega como "?" em aparelhos antigos (mesmo emoji do comprovante).
const EMOJI_PEDIDO = '\u{1F4CB}';

/**
 * Texto do pedido para o WhatsApp do fornecedor (RF-COM-03, D6): um bloco por item com produto, cor, tamanho,
 * código, quantidade × valor unitário e subtotal; total em negrito. `loja` e `data` (AAAA-MM-DD) são opcionais.
 */
export function textoDoPedido(p: {
  numero: number;
  loja?: string;
  data?: string;
  itens: {
    codigo: string;
    nome: string;
    cor: string;
    tamanho: string;
    quantidade: number;
    custoUnitarioCentavos: number;
  }[];
}): string {
  const [ano, mes, dia] = (p.data ?? '').split('-');
  const quando = ano && mes && dia ? `${dia}/${mes}/${ano}` : '';
  const cabecalho = [p.loja?.trim() ?? '', quando].filter(Boolean).join(' · ');
  const itens = p.itens.map((i) => [
    negritoWhatsApp(i.nome.trim() || i.codigo),
    [i.cor, i.tamanho, i.codigo].filter(Boolean).join(' · '),
    `${i.quantidade} × ${reais(i.custoUnitarioCentavos)}`,
    `Subtotal: ${reais(i.quantidade * i.custoUnitarioCentavos)}`,
  ]);
  const total = p.itens.reduce((soma, i) => soma + i.quantidade * i.custoUnitarioCentavos, 0);
  return blocosWhatsApp([
    [`${EMOJI_PEDIDO} ${negritoWhatsApp(`Pedido de compra ${p.numero}`)}`, cabecalho],
    ...itens,
    [negritoWhatsApp(`Total: ${reais(total)}`), 'Pode confirmar o recebimento deste pedido? Obrigado! \u{1F64F}'],
  ]);
}

/** Abre a conversa do fornecedor com o pedido já escrito (RF-COM-03). WhatsApp normalizado, sem o 55. */
export function linkPedidoWhatsApp(whatsapp: string, texto: string): string {
  return `https://wa.me/55${whatsapp}?text=${encodeURIComponent(texto)}`;
}

/** CNPJ só com dígitos (14) ou `null` se vazio/inválido. Aceita máscara. */
export function normalizarCnpj(entrada: string | null | undefined): string | null {
  if (entrada == null) return null;
  const texto = entrada.trim();
  if (texto === '') return null;
  if (!/^[0-9.\s/-]+$/.test(texto)) return null;
  const digitos = texto.replace(/\D/g, '');
  return digitos.length === 14 ? digitos : null;
}
