import type { FormaPagamento } from '@ailow/shared';
import { dividirEmParcelas } from '@ailow/shared/puro';
import { centavosParaTexto, formatarReais, reaisParaCentavos } from '../../lib/dinheiro';
import { FORMAS } from './rotulos';

/** D-V8: linha do modo dividido. `texto` em branco na ÚLTIMA linha = o que ainda falta. */
export interface LinhaDivisao {
  id: string;
  forma: FormaPagamento;
  texto: string;
}

export interface ResumoDivisao {
  /** Valor efetivo de cada linha (null = inválido ou em branco fora da última). */
  valores: (number | null)[];
  soma: number;
  falta: number;
  passou: number;
  fecha: boolean;
}

export function resumoDivisao(total: number, linhas: LinhaDivisao[]): ResumoDivisao {
  const digitados = linhas.map((l) => (l.texto.trim() === '' ? null : reaisParaCentavos(l.texto)));
  const ultima = linhas.length - 1;
  const somaAntes = digitados.slice(0, ultima).reduce<number>((s, v) => s + (v ?? 0), 0);
  const valores = digitados.map((v, i) => (i === ultima && linhas[i]!.texto.trim() === '' ? Math.max(total - somaAntes, 0) : v));
  const soma = valores.reduce<number>((s, v) => s + (v ?? 0), 0);
  const todosValidos = valores.length > 0 && valores.every((v) => v !== null && v >= 1);
  return {
    valores,
    soma,
    falta: Math.max(total - soma, 0),
    passou: Math.max(soma - total, 0),
    fecha: todosValidos && soma === total,
  };
}

/** Texto do que impede de fechar; null quando a soma bate com o total. */
export function mensagemDivisao(r: ResumoDivisao): string | null {
  if (r.fecha) return null;
  if (r.valores.some((v) => v === null || v < 1)) return 'Preencha um valor maior que zero em cada forma.';
  if (r.passou > 0) return `Passou ${formatarReais(r.passou)}: a soma tem de ser igual ao total.`;
  return `Falta ${formatarReais(r.falta)}: a soma tem de ser igual ao total.`;
}

/** Pagamentos do corpo da venda: 1 forma leva o total; dividido usa os valores das linhas. */
export function pagamentosDaVenda(
  total: number | null,
  forma: FormaPagamento | null,
  linhas: LinhaDivisao[] | null,
): { forma: FormaPagamento; valor: number }[] {
  if (total === null || total <= 0) return [];
  if (linhas) {
    const r = resumoDivisao(total, linhas);
    return linhas.map((l, i) => ({ forma: l.forma, valor: r.valores[i] ?? 0 }));
  }
  return forma ? [{ forma, valor: total }] : [];
}

/** "Adicionar outra forma": a 1ª linha leva a forma já escolhida; a 2ª, a primeira forma diferente. */
export function iniciarDivisao(forma: FormaPagamento | null, novoId: () => string, total?: number): LinhaDivisao[] {
  const primeira = forma ?? 'dinheiro';
  const segunda = FORMAS.find((f) => f !== primeira) as FormaPagamento;
  return redividir(
    [
      { id: novoId(), forma: primeira, texto: '' },
      { id: novoId(), forma: segunda, texto: '' },
    ],
    total,
  );
}

/**
 * S19 (A6/C6, D-G19): ao ACRESCENTAR ou REMOVER uma forma, o total é redividido igualmente entre TODAS as linhas
 * (`dividirEmParcelas`: resto de centavos na última). Um valor editado à mão vale só até a próxima inclusão/remoção.
 * Sem total (ou total inválido) as linhas ficam como estão.
 */
function redividir(linhas: LinhaDivisao[], total: number | undefined): LinhaDivisao[] {
  if (total === undefined || !Number.isSafeInteger(total) || total < 0 || linhas.length === 0) return linhas;
  const partes = dividirEmParcelas(total, linhas.length);
  return linhas.map((l, i) => ({ ...l, texto: centavosParaTexto(partes[i]!) }));
}

/** "Adicionar outra forma" no modo dividido: entra uma linha nova (forma ainda não usada) e o total é redividido entre todas. */
export function adicionarLinha(total: number, linhas: LinhaDivisao[], novoId: () => string): LinhaDivisao[] {
  const livre = FORMAS.find((f) => !linhas.some((l) => l.forma === f)) ?? FORMAS[0]!;
  return redividir([...linhas, { id: novoId(), forma: livre, texto: '' }], total);
}

/** Remove a linha; sobrando só 1, volta ao caminho de 1 forma (que passa a levar o total); com 2+, redivide o total. */
export function removerLinha(
  linhas: LinhaDivisao[],
  id: string,
  total?: number,
): { linhas: LinhaDivisao[] | null; forma: FormaPagamento | null } {
  const resto = linhas.filter((l) => l.id !== id);
  if (resto.length <= 1) return { linhas: null, forma: resto[0]?.forma ?? null };
  return { linhas: redividir(resto, total), forma: null };
}
