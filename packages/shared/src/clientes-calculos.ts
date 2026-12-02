// Regras puras do cliente (S09, RF-CLI-01/03; D8). Sem Zod: o app web usa estas funções pelo ponto de entrada `puro`.

// Só dígitos e a pontuação comum de telefone; qualquer outro caractere (letra, emoji, dígito de outro alfabeto) recusa.
const FORMATO_DIGITADO = /^[0-9\s()+.-]+$/;
// DDD (2 dígitos, nenhum zero) + 9 + 8 dígitos. Fixo (10 dígitos) não serve: o WhatsApp é o canal (D8).
const CELULAR_BR = /^[1-9][1-9]9[0-9]{8}$/;

/** Celular só com dígitos (DDD + 9 dígitos) ou `null` se não for um celular brasileiro válido. Aceita máscara e +55. */
export function normalizarCelular(entrada: string): string | null {
  const texto = entrada.trim();
  if (!FORMATO_DIGITADO.test(texto)) return null;
  let digitos = texto.replace(/\D/g, '');
  if (digitos.length === 13 && digitos.startsWith('55')) digitos = digitos.slice(2);
  return CELULAR_BR.test(digitos) ? digitos : null;
}

/**
 * Dígitos a procurar no celular quando o texto da busca parece um telefone (RF-CLI-02); senão `''` e a busca é só por
 * nome. Um celular completo (inclusive com +55) vira os 11 dígitos; um pedaço fica como foi digitado.
 */
export function digitosDaBusca(texto: string): string {
  const completo = normalizarCelular(texto);
  if (completo !== null) return completo;
  const t = texto.trim();
  return FORMATO_DIGITADO.test(t) ? t.replace(/\D/g, '') : '';
}

/** "11912345678" → "(11) 91234-5678". Recebe um celular já normalizado. */
export function mascararCelular(celular: string): string {
  return `(${celular.slice(0, 2)}) ${celular.slice(2, 7)}-${celular.slice(7)}`;
}

// ---- Dados extras (S07, G2, ADR 021): CPF, aniversário e endereço, todos opcionais.

/** As 27 unidades da federação (UF), em ordem alfabética. */
export const UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA',
  'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
] as const;

/** Aniversário anterior a esta data é erro de digitação (ADR 021). */
export const NASCIMENTO_MINIMO = '1900-01-01';

const FORMATO_CPF = /^[0-9.\-\s]+$/;
const FORMATO_CEP = /^[0-9.\-\s]+$/;

// Dígito verificador do CPF: soma dos dígitos com pesos decrescentes; resto de (soma*10) por 11, 10 vira 0.
function digitoCpf(base: string): number {
  let soma = 0;
  for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (base.length + 1 - i);
  const resto = (soma * 10) % 11;
  return resto === 10 ? 0 : resto;
}

/** CPF só com 11 dígitos, ou `null` se o formato ou os dígitos verificadores não fecham (ou se são todos iguais). */
export function normalizarCpf(entrada: string): string | null {
  const texto = entrada.trim();
  if (!FORMATO_CPF.test(texto)) return null;
  const d = texto.replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return null;
  const d1 = digitoCpf(d.slice(0, 9));
  const d2 = digitoCpf(d.slice(0, 10));
  return d1 === Number(d[9]) && d2 === Number(d[10]) ? d : null;
}

/** "12345678909" → "***.456.789-**": a lista nunca mostra o CPF inteiro (D-G2). Recebe um CPF já normalizado. */
export function mascararCpf(cpf: string): string {
  return `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`;
}

/** CEP só com 8 dígitos (aceita "01310-100"), ou `null`. */
export function normalizarCep(entrada: string): string | null {
  const texto = entrada.trim();
  if (!FORMATO_CEP.test(texto)) return null;
  const d = texto.replace(/\D/g, '');
  return d.length === 8 ? d : null;
}

/** Data `AAAA-MM-DD` real (sem 30/02), não futura em relação a `hoje` (`AAAA-MM-DD`) e a partir de 1900. */
export function nascimentoValido(iso: string, hoje: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const data = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== iso) return false;
  return iso >= NASCIMENTO_MINIMO && iso <= hoje;
}

/** Link que abre a conversa no WhatsApp (RF-CLI-03). Recebe um celular já normalizado. */
export function linkWhatsApp(celular: string): string {
  return `https://wa.me/55${celular}`;
}
