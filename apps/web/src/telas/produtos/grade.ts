import type { SkuNovo } from '@ailow/shared';
import {
  CORES_PADRAO,
  ESTOQUE_MAXIMO,
  MAX_CORES_POR_PRODUTO,
  PRECO_MAXIMO_CENTAVOS,
  chaveCor,
  compararTamanhos,
  letrasDaCor,
  precoSugeridoCentavos,
} from '@ailow/shared/puro';
import { reaisParaCentavos } from '../../lib/dinheiro';

// Regras do passo a passo de "Novo produto" (RF-PRO-01) que não dependem da tela: grades da pesquisa P1,
// combinações tamanho × cor, quantidades digitadas e preço sugerido. A API valida tudo de novo (esta é só a tela).

export const GRADES = [
  { id: 'letras', rotulo: 'P, M, G, GG', tamanhos: ['P', 'M', 'G', 'GG'] },
  { id: 'sutia', rotulo: 'Sutiã 40 a 56', tamanhos: ['40', '42', '44', '46', '48', '50', '52', '54', '56'] },
  { id: 'unico', rotulo: 'Tamanho único', tamanhos: ['U'] },
] as const;

// Cores padrão de toda empresa nova (ADR 017: a lista real vem da configuração da empresa, GET /opcoes-grade).
export const CORES_SUGERIDAS = CORES_PADRAO.map((c) => c.nome);

/**
 * ADR 017: grupos de chips do passo "Tamanhos". Os tamanhos vêm da configuração (ativos) mais os digitados agora;
 * os grupos das GRADES só organizam a tela. Grupo sem nenhum tamanho some; o resto vai para "outros".
 */
export function gruposDeTamanho(ativos: readonly string[], digitados: readonly string[]): { id: string; tamanhos: string[] }[] {
  const todos = [...new Set([...ativos, ...digitados])];
  const nosGrupos = new Set<string>(GRADES.flatMap((g) => [...g.tamanhos]));
  const grupos = GRADES.map((g) => ({ id: g.id as string, tamanhos: todos.filter((t) => (g.tamanhos as readonly string[]).includes(t)).sort(compararTamanhos) }));
  const outros = todos.filter((t) => !nosGrupos.has(t)).sort(compararTamanhos);
  return [...grupos, { id: 'outros', tamanhos: outros }].filter((g) => g.tamanhos.length > 0);
}

// Amostra de cor dos chips (S10). Só as sugeridas têm tom; cor digitada à mão fica sem amostra (null).
const AMOSTRAS_DE_COR: Record<string, string> = {
  preto: '#111111',
  nude: '#e3bc9a',
  branco: '#ffffff',
  vermelho: '#d32f2f',
  chocolate: '#5d3a1a',
  vinho: '#722f37',
  rosa: '#f48fb1',
  azul: '#1e64c8',
};

export function amostraDaCor(cor: string): string | null {
  return AMOSTRAS_DE_COR[chaveCor(cor)] ?? null;
}

const TAMANHO_VALIDO = /^[A-Z0-9]{1,3}$/;

/** Liga/desliga um tamanho; a lista fica na ordem de grade (P, M, G, GG… 40, 42…). */
export function alternarTamanho(tamanhos: readonly string[], tamanho: string): string[] {
  const novo = tamanhos.includes(tamanho) ? tamanhos.filter((t) => t !== tamanho) : [...tamanhos, tamanho];
  return novo.sort(compararTamanhos);
}

/** Tamanho único (grade 'unico'): não combina com nenhum outro tamanho (PR10). */
export const TAMANHO_UNICO = 'U';

/**
 * Liga/desliga um tamanho respeitando a exclusividade do Tamanho único: marcar o "U" desmarca todos os outros
 * (letras, numerações e digitados); marcar qualquer outro desmarca o "U".
 */
export function alternarTamanhoExclusivo(tamanhos: readonly string[], tamanho: string): string[] {
  if (tamanho === TAMANHO_UNICO) return tamanhos.includes(TAMANHO_UNICO) ? [] : [TAMANHO_UNICO];
  return alternarTamanho(
    tamanhos.filter((t) => t !== TAMANHO_UNICO),
    tamanho,
  );
}

/** Tamanho digitado à mão (ex.: G1): maiúsculas, 1 a 3 letras ou números. Inválido ou repetido não entra. */
export function adicionarTamanho(tamanhos: readonly string[], digitado: string): string[] {
  const t = digitado.trim().toUpperCase();
  if (!TAMANHO_VALIDO.test(t) || tamanhos.includes(t)) return [...tamanhos];
  return [...tamanhos, t].sort(compararTamanhos);
}

/** Liga/desliga uma cor sem diferenciar maiúsculas nem acento ("Rosa Chá" = "rosa cha"). */
export function alternarCor(cores: readonly string[], cor: string): string[] {
  const chave = chaveCor(cor);
  return cores.some((c) => chaveCor(c) === chave) ? cores.filter((c) => chaveCor(c) !== chave) : [...cores, cor.trim()];
}

/** Cor digitada à mão: apara, ignora vazia/repetida/sem letra e respeita o limite de cores do produto. */
export function adicionarCor(cores: readonly string[], digitada: string): string[] {
  const cor = digitada.trim();
  const repetida = cores.some((c) => chaveCor(c) === chaveCor(cor));
  if (cor === '' || cor.length > 30 || letrasDaCor(cor) === '' || repetida || cores.length >= MAX_CORES_POR_PRODUTO) {
    return [...cores];
  }
  return [...cores, cor];
}

export const chaveSku = (tamanho: string, cor: string, extras: readonly { slug: string; valor: string }[] = []): string => {
  const base = `${tamanho}|${chaveCor(cor)}`;
  if (extras.length === 0) return base;
  return `${base}|${extras.map((e) => `${e.slug}:${e.valor}`).join('|')}`;
};

export interface Combinacao {
  chave: string;
  tamanho: string;
  cor: string;
  extras: { slug: string; valor: string }[];
}

/** Um SKU por par tamanho × cor: tamanhos na ordem de grade, cores na ordem em que foram escolhidas. */
export function combinacoes(tamanhos: readonly string[], cores: readonly string[]): Combinacao[] {
  return combinacoesComExtras(tamanhos, cores, []);
}

/** Cartesian tamanho × cor × valores de cada eixo extra (na ordem dos eixos). */
export function combinacoesComExtras(
  tamanhos: readonly string[],
  cores: readonly string[],
  eixosExtras: readonly { slug: string; valores: readonly string[] }[],
): Combinacao[] {
  let base: { tamanho: string; cor: string; extras: { slug: string; valor: string }[] }[] = [...tamanhos]
    .sort(compararTamanhos)
    .flatMap((tamanho) => cores.map((cor) => ({ tamanho, cor, extras: [] as { slug: string; valor: string }[] })));
  for (const eixo of eixosExtras) {
    if (eixo.valores.length === 0) return [];
    base = base.flatMap((b) =>
      eixo.valores.map((valor) => ({
        ...b,
        extras: [...b.extras, { slug: eixo.slug, valor }],
      })),
    );
  }
  return base.map((b) => ({ ...b, chave: chaveSku(b.tamanho, b.cor, b.extras) }));
}

/** Quantidade inteira de 0 a 100.000, só dígitos; qualquer outra coisa (vazio, vírgula, sinal) vale null. */
export function inteiroOuNulo(texto: string): number | null {
  const t = texto.trim();
  if (!/^\d{1,6}$/.test(t)) return null;
  const n = Number(t);
  return n <= ESTOQUE_MAXIMO ? n : null;
}

export interface LinhaEstoque {
  inicial: string;
  minimo: string;
}

/**
 * Estoque inicial e mínimo de cada SKU (RF-PRO-01/05). O mínimo é obrigatório: linha em branco ou inválida fica
 * pendente, e enquanto houver pendência nenhum SKU é devolvido (nada de enviar pela metade).
 */
export function skusDoFormulario(
  tamanhos: readonly string[],
  cores: readonly string[],
  linhas: Readonly<Record<string, LinhaEstoque>>,
  eixosExtras: readonly { slug: string; valores: readonly string[] }[] = [],
  /** PR15: custo próprio por variação (chave = chaveSku); quem não está aqui herda o custo do produto. */
  custos: Readonly<Record<string, number>> = {},
): { skus: SkuNovo[]; pendentes: number } {
  const todas = combinacoesComExtras(tamanhos, cores, eixosExtras);
  if (todas.length === 0) return { skus: [], pendentes: 1 };
  const skus: SkuNovo[] = [];
  let pendentes = 0;
  for (const c of todas) {
    const linha = linhas[c.chave];
    const inicial = linha ? inteiroOuNulo(linha.inicial) : null;
    const minimo = linha ? inteiroOuNulo(linha.minimo) : null;
    if (inicial === null || minimo === null) {
      pendentes += 1;
      continue;
    }
    skus.push({
      tamanho: c.tamanho,
      cor: c.cor,
      estoque_inicial: inicial,
      estoque_minimo: minimo,
      extras: c.extras,
      ...(custos[c.chave] !== undefined ? { custo_centavos: custos[c.chave] } : {}),
    });
  }
  return pendentes === 0 ? { skus, pendentes } : { skus: [], pendentes };
}

export interface Precos {
  custo: number | null;
  preco: number | null;
  sugerido: number | null;
}

/** Custo e preço digitados (em reais, com vírgula) e a sugestão custo × (1 + markup) (RN-05). */
export function precosDoFormulario(custoTexto: string, precoTexto: string, markupBps: number): Precos {
  const custo = custoTexto.trim() === '' ? null : reaisParaCentavos(custoTexto);
  const preco = precoTexto.trim() === '' ? null : reaisParaCentavos(precoTexto);
  let sugerido: number | null = null;
  if (custo !== null && custo > 0 && custo <= PRECO_MAXIMO_CENTAVOS) {
    const s = precoSugeridoCentavos(custo, markupBps);
    sugerido = s <= PRECO_MAXIMO_CENTAVOS ? s : null;
  }
  return { custo, preco, sugerido };
}
