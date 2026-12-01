import type { Porte } from '@ailow/shared';

// PR12: rascunho do assistente "Novo produto", guardado no aparelho. O produto só é criado no último passo
// (POST único); sem rascunho, uma queda de internet ou um recarregar perderia dezenas de linhas de estoque.
// Só vai para o armazenamento o que o Dono já digitou na tela: nunca token, PIN ou senha.
// Formato versionado {v:1, salvoEm, dados}; vale 7 dias; qualquer coisa inválida ou de outra versão é ignorada.

export const VERSAO_RASCUNHO = 1;
export const VALIDADE_RASCUNHO_MS = 7 * 24 * 60 * 60 * 1000;

/** O pedaço do `Storage` de que dependemos (permite testar sem navegador). */
export interface ArmazemTexto {
  getItem(chave: string): string | null;
  setItem(chave: string, valor: string): void;
  removeItem(chave: string): void;
}

export interface LinhaRascunho {
  inicial: string;
  minimo: string;
}

export interface DadosRascunho {
  /** Passo em que a pessoa estava e a lista de passos daquele momento (para refazer o histórico ao continuar). */
  passo: string;
  passos: string[];
  categoriaId: string | null;
  nome: string;
  porte: Porte | null;
  atributos: string[];
  tamanhos: string[];
  tamanhosExtras: string[];
  cores: string[];
  coresExtras: string[];
  escolhasExtras: Record<string, string[]>;
  custo: number | null;
  preco: number | null;
  markupTexto: string;
  ultimaEdicao: 'markup' | 'preco';
  fornecedor: string;
  linhas: Record<string, LinhaRascunho>;
  /** PR15: custo próprio por variação (chave = chaveSku, centavos). Ausente em rascunhos antigos. */
  custosVariacao?: Record<string, number>;
}

export interface RascunhoLido {
  salvoEm: number;
  dados: DadosRascunho;
}

/** O usuário pertence a uma única empresa (uuid global), então a chave por usuário já separa empresas. */
export const chaveRascunho = (usuarioId: string): string => `ailow:rascunho-produto:v${VERSAO_RASCUNHO}:${usuarioId}`;

const ehTexto = (x: unknown): x is string => typeof x === 'string';
const ehListaDeTextos = (x: unknown): x is string[] => Array.isArray(x) && x.every(ehTexto);
const ehRegistro = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const ehNumeroOuNulo = (x: unknown): x is number | null => x === null || (typeof x === 'number' && Number.isFinite(x));

function dadosValidos(x: unknown): x is DadosRascunho {
  if (!ehRegistro(x)) return false;
  if (!ehTexto(x.passo) || !ehListaDeTextos(x.passos)) return false;
  if (x.categoriaId !== null && !ehTexto(x.categoriaId)) return false;
  if (!ehTexto(x.nome)) return false;
  if (x.porte !== null && x.porte !== 'slim' && x.porte !== 'plus') return false;
  for (const lista of [x.atributos, x.tamanhos, x.tamanhosExtras, x.cores, x.coresExtras]) {
    if (!ehListaDeTextos(lista)) return false;
  }
  if (!ehRegistro(x.escolhasExtras) || !Object.values(x.escolhasExtras).every(ehListaDeTextos)) return false;
  if (!ehNumeroOuNulo(x.custo) || !ehNumeroOuNulo(x.preco)) return false;
  if (!ehTexto(x.markupTexto) || !ehTexto(x.fornecedor)) return false;
  if (x.ultimaEdicao !== 'markup' && x.ultimaEdicao !== 'preco') return false;
  if (x.custosVariacao !== undefined) {
    if (!ehRegistro(x.custosVariacao)) return false;
    if (!Object.values(x.custosVariacao).every((v) => typeof v === 'number' && Number.isInteger(v) && v >= 0)) return false;
  }
  if (!ehRegistro(x.linhas)) return false;
  return Object.values(x.linhas).every((l) => ehRegistro(l) && ehTexto(l.inicial) && ehTexto(l.minimo));
}

/** Rascunho vazio (nada escolhido, nada digitado) não vale guardar nem oferecer. */
export const rascunhoTemConteudo = (d: DadosRascunho): boolean => d.categoriaId !== null || d.nome.trim() !== '';

export function gravarRascunho(armazem: ArmazemTexto | null, usuarioId: string, dados: DadosRascunho, agora: number): void {
  try {
    armazem?.setItem(chaveRascunho(usuarioId), JSON.stringify({ v: VERSAO_RASCUNHO, salvoEm: agora, dados }));
  } catch {
    // Modo privado ou cota cheia: o assistente segue funcionando, só sem rascunho.
  }
}

export function apagarRascunho(armazem: ArmazemTexto | null, usuarioId: string): void {
  try {
    armazem?.removeItem(chaveRascunho(usuarioId));
  } catch {
    // idem
  }
}

export function lerRascunho(armazem: ArmazemTexto | null, usuarioId: string, agora: number): RascunhoLido | null {
  try {
    const texto = armazem?.getItem(chaveRascunho(usuarioId));
    if (!texto) return null;
    const bruto: unknown = JSON.parse(texto);
    if (!ehRegistro(bruto) || bruto.v !== VERSAO_RASCUNHO) return null;
    const { salvoEm, dados } = bruto;
    if (typeof salvoEm !== 'number' || !Number.isFinite(salvoEm)) return null;
    if (salvoEm > agora || agora - salvoEm > VALIDADE_RASCUNHO_MS) return null;
    if (!dadosValidos(dados)) return null;
    return { salvoEm, dados };
  } catch {
    return null;
  }
}

/** `localStorage` quando existe e deixa ser tocado (pode lançar erro em modo privado). */
export function armazemDoNavegador(): ArmazemTexto | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
