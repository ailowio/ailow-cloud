import type { Porte, SkuNovo } from '@ailow/shared';
import { rotuloPorte } from './rotulos';

/** PR14 / D-P1: "Categoria · Slim · nº 0007"; porte nulo (produto novo) não aparece, legado com porte continua. */
export function linhaDoProduto(p: { categoria_nome: string; porte: Porte | null; numero: number }): string {
  return [p.categoria_nome, p.porte === null ? null : rotuloPorte(p.porte), `nº ${String(p.numero).padStart(4, '0')}`]
    .filter((x): x is string => x !== null)
    .join(' · ');
}

/** O extra vai para a API pelo código curto do valor (Slim = SLI); sem código, segue o próprio valor. */
export function extrasComCodigo(
  skus: readonly SkuNovo[],
  eixos: readonly { slug: string; codigos: Readonly<Record<string, string>> }[],
): SkuNovo[] {
  const porSlug = new Map(eixos.map((e) => [e.slug, e.codigos]));
  return skus.map((s) => ({
    ...s,
    extras: (s.extras ?? []).map((x) => ({ slug: x.slug, valor: porSlug.get(x.slug)?.[x.valor] ?? x.valor })),
  }));
}

/** Eixo pronto da aba Eixos: Modelagem com Slim e Plus (ADR 020). */
export const PRESET_MODELAGEM = {
  nome: 'Modelagem',
  valores: [
    { nome: 'Slim', codigo: 'SLI' },
    { nome: 'Plus', codigo: 'PLU' },
  ],
} as const;
