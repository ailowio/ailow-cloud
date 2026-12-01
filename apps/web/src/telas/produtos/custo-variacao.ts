import type { Combinacao } from './grade';

// PR15 / D-P2 (ADR 020): custo geral + ajuste por variação. No assistente guardamos só o que a pessoa digitou por
// variação (chave = chaveSku, centavos inteiros, RN-01); vazio = usa o custo geral. Preço e markup seguem o custo geral.

export type CustosPorVariacao = Readonly<Record<string, number>>;

const valido = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

/** O que vai para a API: só variações que ainda existem na grade, com valor válido e diferente do custo geral. */
export function custosParaEnvio(custos: CustosPorVariacao, custoGeral: number | null, grade: readonly Combinacao[]): Record<string, number> {
  if (custoGeral === null) return {};
  const chaves = new Set(grade.map((c) => c.chave));
  const saida: Record<string, number> = {};
  for (const [chave, valor] of Object.entries(custos)) {
    if (chaves.has(chave) && valido(valor) && valor !== custoGeral) saida[chave] = valor;
  }
  return saida;
}

export function quantasComCustoProprio(custos: CustosPorVariacao, custoGeral: number | null, grade: readonly Combinacao[]): number {
  return Object.keys(custosParaEnvio(custos, custoGeral, grade)).length;
}

export const rotuloVariacao = (c: Pick<Combinacao, 'tamanho' | 'cor' | 'extras'>): string =>
  [c.tamanho, c.cor, ...c.extras.map((e) => e.valor)].join(' · ');

export interface FiltroVariacoes {
  tamanho: string | null;
  cor: string | null;
}

export function filtrarVariacoes(grade: readonly Combinacao[], f: FiltroVariacoes): Combinacao[] {
  return grade.filter((c) => (f.tamanho === null || c.tamanho === f.tamanho) && (f.cor === null || c.cor === f.cor));
}

/** Tamanhos e cores presentes na grade, na ordem em que aparecem (sem repetir). */
export function opcoesDeFiltro(grade: readonly Combinacao[]): { tamanhos: string[]; cores: string[] } {
  return { tamanhos: [...new Set(grade.map((c) => c.tamanho))], cores: [...new Set(grade.map((c) => c.cor))] };
}
