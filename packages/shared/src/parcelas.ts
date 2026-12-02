// Divisão automática em parcelas (S19 · A6/C6). Sem Zod: o app web usa por `@ailow/shared/puro`.
// Partes iguais (floor); a diferença de centavos vai para a ÚLTIMA parcela. Dinheiro em centavos inteiros (RN-01).

export function dividirEmParcelas(totalCentavos: number, n: number): number[] {
  if (!Number.isInteger(n) || n < 1) throw new Error(`dividirEmParcelas: n deve ser inteiro >= 1 (recebido ${n})`);
  if (!Number.isSafeInteger(totalCentavos) || totalCentavos < 0) {
    throw new Error(`dividirEmParcelas: total deve ser inteiro >= 0 em centavos (recebido ${totalCentavos})`);
  }
  const base = Math.floor(totalCentavos / n);
  const partes = Array.from({ length: n }, () => base);
  partes[n - 1] = base + (totalCentavos - base * n);
  return partes;
}
