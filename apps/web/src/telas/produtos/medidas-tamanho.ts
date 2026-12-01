import { MEDIDAS_TAMANHO, type MedidaItem, type MedidaTamanho } from '@ailow/shared';

// PR16 / D-P3: regras puras da tabela de medidas (cm inteiros) da empresa: exibição no detalhe e edição em Gerenciar.

export interface Faixa {
  min: number;
  max: number;
}

export interface LinhaMedidas {
  tamanho: string;
  faixas: Partial<Record<MedidaTamanho, Faixa>>;
}

export const COLUNAS_MEDIDAS: { medida: MedidaTamanho; rotulo: string }[] = [
  { medida: 'embaixo_busto', rotulo: 'Embaixo do busto' },
  { medida: 'busto', rotulo: 'Busto*' },
  { medida: 'cintura', rotulo: 'Cintura' },
  { medida: 'quadril', rotulo: 'Quadril' },
];

/** "77 a 82"; faixa de um valor só mostra o número; sem faixa, "—". */
export function faixaTexto(f: Faixa | undefined): string {
  if (!f) return '—';
  return f.min === f.max ? `${f.min}` : `${f.min} a ${f.max}`;
}

/** Agrupa por tamanho na ordem em que aparecem (a API devolve na ordem gravada pelo Dono). */
export function linhasDaTabela(itens: MedidaItem[]): LinhaMedidas[] {
  const linhas: LinhaMedidas[] = [];
  for (const i of itens) {
    let l = linhas.find((x) => x.tamanho === i.tamanho);
    if (!l) {
      l = { tamanho: i.tamanho, faixas: {} };
      linhas.push(l);
    }
    l.faixas[i.medida] = { min: i.min_cm, max: i.max_cm };
  }
  return linhas;
}

/** Só as células preenchidas, na ordem dos tamanhos e das colunas (é o corpo do PUT). */
export function itensDaTabela(linhas: LinhaMedidas[]): MedidaItem[] {
  return linhas.flatMap((l) =>
    MEDIDAS_TAMANHO.flatMap((medida) => {
      const f = l.faixas[medida];
      return f ? [{ tamanho: l.tamanho, medida, min_cm: f.min, max_cm: f.max }] : [];
    }),
  );
}

/** Troca (ou, com `undefined`, esvazia) uma célula, sem mexer na lista original. */
export function aplicarFaixa(linhas: LinhaMedidas[], tamanho: string, medida: MedidaTamanho, faixa: Faixa | undefined): LinhaMedidas[] {
  return linhas.map((l) => {
    if (l.tamanho !== tamanho) return l;
    const faixas = { ...l.faixas };
    if (faixa) faixas[medida] = faixa;
    else delete faixas[medida];
    return { tamanho: l.tamanho, faixas };
  });
}

export const tamanhoValido = (t: string): boolean => /^[A-Z0-9]{1,3}$/.test(t);
