import { UFS, nascimentoValido, normalizarCep, normalizarCpf } from '@ailow/shared/puro';

// S09 (G2, G3, D-G6, ADR 021): CPF, aniversário e endereço do cliente, todos opcionais. Funções puras da tela:
// máscaras ao digitar, validação (as mesmas regras do contrato, reaproveitadas do shared) e o corpo da API.

export interface ExtrasCliente {
  /** Como a pessoa digitou (com máscara). */
  cpf: string;
  /** AAAA-MM-DD ou vazio. */
  nascimento: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export const EXTRAS_VAZIOS: ExtrasCliente = {
  cpf: '',
  nascimento: '',
  cep: '',
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: '',
};

export const CAMPOS_EXTRAS = Object.keys(EXTRAS_VAZIOS) as (keyof ExtrasCliente)[];

const MSG_CPF = 'CPF inválido, confira os números.';
const MSG_CEP = 'CEP com 8 dígitos, por exemplo 01310-100.';
const MSG_UF = 'UF inválida, por exemplo SP.';
const MSG_NASCIMENTO = 'Aniversário inválido: escolha uma data de 1900 até hoje.';

const soDigitos = (t: string, max: number): string => t.replace(/\D/g, '').slice(0, max);

/** "12345678909" (ou texto parcial) -> "123.456.789-09", enquanto a pessoa digita. */
export function mascararCpfDigitando(entrada: string): string {
  const d = soDigitos(entrada, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** "01310100" (ou texto parcial) -> "01310-100". */
export function mascararCepDigitando(entrada: string): string {
  const d = soDigitos(entrada, 8);
  return d.length <= 5 ? d : `${d.slice(0, 5)}-${d.slice(5)}`;
}

/** CPF guardado (11 dígitos) -> "000.000.000-00" para mostrar na ficha. */
export const formatarCpf = (cpf: string): string => mascararCpfDigitando(cpf);

export type ErrosExtras = Partial<Record<keyof ExtrasCliente, string>>;

/** Erro por campo (vazio é válido: tudo é opcional). `hoje` = AAAA-MM-DD no fuso da loja. */
export function errosDosExtras(e: ExtrasCliente, hoje: string): ErrosExtras {
  const erros: ErrosExtras = {};
  if (e.cpf.trim() !== '' && normalizarCpf(e.cpf) === null) erros.cpf = MSG_CPF;
  if (e.nascimento.trim() !== '' && !nascimentoValido(e.nascimento.trim(), hoje)) erros.nascimento = MSG_NASCIMENTO;
  if (e.cep.trim() !== '' && normalizarCep(e.cep) === null) erros.cep = MSG_CEP;
  if (e.uf.trim() !== '' && !(UFS as readonly string[]).includes(e.uf.trim().toUpperCase())) erros.uf = MSG_UF;
  return erros;
}

export const primeiroErro = (erros: ErrosExtras): string | null => {
  const campo = CAMPOS_EXTRAS.find((c) => erros[c] !== undefined);
  return campo ? (erros[campo] as string) : null;
};

export type ExtrasParaApi = { [K in keyof ExtrasCliente]?: string | null };

/**
 * Campos extras do corpo da API. Novo cadastro: só o que foi preenchido. Edição: todos os 9, e o vazio vai como
 * `null` (a API apaga o campo; ausente manteria o valor antigo, ADR 021).
 */
export function extrasParaApi(e: ExtrasCliente, modo: 'novo' | 'editar'): ExtrasParaApi {
  const corpo: ExtrasParaApi = {};
  for (const campo of CAMPOS_EXTRAS) {
    let valor = e[campo].trim();
    if (campo === 'uf') valor = valor.toUpperCase();
    if (valor !== '') corpo[campo] = valor;
    else if (modo === 'editar') corpo[campo] = null;
  }
  return corpo;
}

type DadosDaFicha = { [K in keyof ExtrasCliente]: string | null };

/** Valores iniciais da edição, a partir da ficha (CPF e CEP já com máscara). */
export function extrasDaFicha(c: DadosDaFicha): ExtrasCliente {
  return {
    cpf: c.cpf ? mascararCpfDigitando(c.cpf) : '',
    nascimento: c.nascimento ?? '',
    cep: c.cep ? mascararCepDigitando(c.cep) : '',
    logradouro: c.logradouro ?? '',
    numero: c.numero ?? '',
    complemento: c.complemento ?? '',
    bairro: c.bairro ?? '',
    cidade: c.cidade ?? '',
    uf: c.uf ?? '',
  };
}

/** Endereço da ficha em linhas curtas, só com o que existe. */
export function enderecoEmLinhas(c: Pick<DadosDaFicha, 'cep' | 'logradouro' | 'numero' | 'complemento' | 'bairro' | 'cidade' | 'uf'>): string[] {
  const linhas: string[] = [];
  const rua = [c.logradouro, c.numero].filter(Boolean).join(', ');
  const primeira = [rua, c.complemento].filter(Boolean).join(' · ');
  if (primeira) linhas.push(primeira);
  const cidadeUf = [c.cidade, c.uf].filter(Boolean).join('/');
  const segunda = [c.bairro, cidadeUf].filter(Boolean).join(' · ');
  if (segunda) linhas.push(segunda);
  if (c.cep) linhas.push(`CEP ${mascararCepDigitando(c.cep)}`);
  return linhas;
}
