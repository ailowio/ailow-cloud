// PR13: acrescentar uma característica (renda, bojo) à ficha da categoria, dentro do assistente de produto.
// Limites espelham packages/shared/src/configuracoes.ts (atributosSchema): 1-40 caracteres, no máximo 20, sem repetidos.
export const MAX_CARACTERISTICAS = 20;
export const MAX_TEXTO_CARACTERISTICA = 40;

export type ResultadoCaracteristica = { ok: true; atributos: string[] } | { ok: false; motivo: string };

/** Ficha nova = a atual + a característica digitada; ou o motivo (em português) de não poder. */
export function somarCaracteristica(atuais: string[], texto: string): ResultadoCaracteristica {
  const nova = texto.trim();
  if (nova === '') return { ok: false, motivo: 'Escreva a característica (ex.: renda).' };
  if (nova.length > MAX_TEXTO_CARACTERISTICA) {
    return { ok: false, motivo: `Use até ${MAX_TEXTO_CARACTERISTICA} caracteres.` };
  }
  if (atuais.some((a) => a.toLowerCase() === nova.toLowerCase())) {
    return { ok: false, motivo: 'Essa característica já existe.' };
  }
  if (atuais.length >= MAX_CARACTERISTICAS) {
    return { ok: false, motivo: `A categoria já tem ${MAX_CARACTERISTICAS} características.` };
  }
  return { ok: true, atributos: [...atuais, nova] };
}
