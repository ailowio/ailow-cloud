// Máscara do celular ao digitar (D-V6, VF-B1): "(11) 91234-5678". Só a tela usa; a API continua recebendo dígitos
// (`normalizarCelular` de @ailow/shared/puro aceita o texto mascarado e devolve os 11 dígitos).

const MAX_DIGITOS = 11;

/** Só os dígitos do celular: tira o +55 colado (com "+" ou 13 dígitos) e corta no 11º. */
function digitosDoCelular(entrada: string): { digitos: string; removidos: number } {
  let digitos = entrada.replace(/\D/g, '');
  let removidos = 0;
  const comMais = entrada.trim().startsWith('+');
  if (digitos.length > MAX_DIGITOS && digitos.startsWith('55') && (comMais || digitos.length === 13)) {
    digitos = digitos.slice(2);
    removidos = 2;
  }
  return { digitos: digitos.slice(0, MAX_DIGITOS), removidos };
}

function formatar(digitos: string): string {
  if (digitos === '') return '';
  if (digitos.length <= 2) return `(${digitos}`;
  if (digitos.length <= 7) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}

/** Texto digitado ou colado -> texto mascarado. */
export function mascararDigitando(entrada: string): string {
  return formatar(digitosDoCelular(entrada).digitos);
}

/** Posição no texto formatado logo depois do n-ésimo dígito. */
function posicaoAposDigitos(texto: string, n: number): number {
  if (n <= 0) return 0;
  let vistos = 0;
  for (let i = 0; i < texto.length; i++) {
    if (/\d/.test(texto[i] as string)) {
      vistos += 1;
      if (vistos === n) return i + 1;
    }
  }
  return texto.length;
}

/**
 * Aplica a máscara a um `onChange` e calcula onde o cursor deve ficar (o mesmo dígito, não o fim do campo).
 * Backspace sobre um separador não muda os dígitos: nesse caso apaga o dígito anterior, senão o campo travaria.
 */
export function aplicarMascaraCelular(novo: string, cursor: number, anterior: string): { texto: string; cursor: number } {
  const antes = novo.slice(0, cursor).replace(/\D/g, '').length;
  const { digitos, removidos } = digitosDoCelular(novo);
  const digitosAnteriores = digitosDoCelular(anterior).digitos;

  let finais = digitos;
  let noCursor = Math.max(0, antes - removidos);
  if (digitos !== '' && digitos === digitosAnteriores && novo.length < anterior.length && noCursor > 0) {
    finais = digitos.slice(0, noCursor - 1) + digitos.slice(noCursor);
    noCursor -= 1;
  }
  const texto = formatar(finais);
  return { texto, cursor: posicaoAposDigitos(texto, Math.min(noCursor, finais.length)) };
}
