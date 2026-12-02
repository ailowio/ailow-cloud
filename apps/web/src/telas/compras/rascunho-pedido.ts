import { type ArmazemTexto } from '../produtos/rascunho-produto';
import type { PecaDoCard } from '../vendas/CartaoPecaVenda';

// S30 · D4, A8: rascunho do assistente "Novo pedido", guardado no aparelho, no mesmo desenho do rascunho do Novo produto
// (PR12): o pedido só é criado no último passo; sair e voltar não pode perder fornecedor, peças, quantidades e custos.
// Só vai para o armazenamento o que a pessoa já vê na tela: nunca token, PIN ou senha.
// Formato versionado {v:1, salvoEm, dados}; vale 7 dias; qualquer coisa inválida ou de outra versão é ignorada.

export const VERSAO_RASCUNHO_PEDIDO = 1;
export const VALIDADE_RASCUNHO_PEDIDO_MS = 7 * 24 * 60 * 60 * 1000;

export interface LinhaRascunhoPedido {
  sku_id: string;
  rotulo: string;
  quantidade: number;
  custoTexto: string;
  peca?: PecaDoCard;
}

export interface DadosRascunhoPedido {
  /** Passo em que a pessoa estava e a lista de passos daquele momento (para refazer o histórico ao continuar). */
  passo: string;
  passos: string[];
  fornecedorId: string | null;
  /** Só para mostrar na oferta e na confirmação sem nova consulta. */
  fornecedorNome: string;
  linhas: LinhaRascunhoPedido[];
}

export interface RascunhoPedidoLido {
  salvoEm: number;
  dados: DadosRascunhoPedido;
}

/** O usuário pertence a uma única empresa (uuid global), então a chave por usuário já separa empresas. */
export const chaveRascunhoPedido = (usuarioId: string): string =>
  `ailow:rascunho-pedido:v${VERSAO_RASCUNHO_PEDIDO}:${usuarioId}`;

const ehTexto = (x: unknown): x is string => typeof x === 'string';
const ehListaDeTextos = (x: unknown): x is string[] => Array.isArray(x) && x.every(ehTexto);
const ehRegistro = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const ehInteiro = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x);

function pecaValida(x: unknown): x is PecaDoCard {
  if (!ehRegistro(x)) return false;
  if (!ehTexto(x.skuId) || !ehTexto(x.codigo) || !ehTexto(x.nome) || !ehTexto(x.detalhe)) return false;
  if (typeof x.estoque !== 'number' || !Number.isFinite(x.estoque)) return false;
  if (x.estoqueMinimo !== undefined && (typeof x.estoqueMinimo !== 'number' || !Number.isFinite(x.estoqueMinimo))) return false;
  if (x.precoCentavos !== undefined && (typeof x.precoCentavos !== 'number' || !Number.isFinite(x.precoCentavos))) return false;
  if (x.caracteristicas !== undefined) {
    if (!Array.isArray(x.caracteristicas)) return false;
    if (!x.caracteristicas.every((c) => ehRegistro(c) && ehTexto(c.rotulo) && ehTexto(c.valor))) return false;
  }
  return true;
}

function linhaValida(x: unknown): x is LinhaRascunhoPedido {
  if (!ehRegistro(x)) return false;
  if (!ehTexto(x.sku_id) || !ehTexto(x.rotulo) || !ehTexto(x.custoTexto)) return false;
  if (!ehInteiro(x.quantidade) || x.quantidade < 1) return false;
  return x.peca === undefined || pecaValida(x.peca);
}

function dadosValidos(x: unknown): x is DadosRascunhoPedido {
  if (!ehRegistro(x)) return false;
  if (!ehTexto(x.passo) || !ehListaDeTextos(x.passos)) return false;
  if (x.fornecedorId !== null && !ehTexto(x.fornecedorId)) return false;
  if (!ehTexto(x.fornecedorNome)) return false;
  return Array.isArray(x.linhas) && x.linhas.every(linhaValida);
}

/** Rascunho vazio (nada escolhido) não vale guardar nem oferecer. */
export const rascunhoPedidoTemConteudo = (d: DadosRascunhoPedido): boolean => d.fornecedorId !== null || d.linhas.length > 0;

export function gravarRascunhoPedido(armazem: ArmazemTexto | null, usuarioId: string, dados: DadosRascunhoPedido, agora: number): void {
  try {
    armazem?.setItem(chaveRascunhoPedido(usuarioId), JSON.stringify({ v: VERSAO_RASCUNHO_PEDIDO, salvoEm: agora, dados }));
  } catch {
    // Modo privado ou cota cheia: o assistente segue funcionando, só sem rascunho.
  }
}

export function apagarRascunhoPedido(armazem: ArmazemTexto | null, usuarioId: string): void {
  try {
    armazem?.removeItem(chaveRascunhoPedido(usuarioId));
  } catch {
    // idem
  }
}

export function lerRascunhoPedido(armazem: ArmazemTexto | null, usuarioId: string, agora: number): RascunhoPedidoLido | null {
  try {
    const texto = armazem?.getItem(chaveRascunhoPedido(usuarioId));
    if (!texto) return null;
    const bruto: unknown = JSON.parse(texto);
    if (!ehRegistro(bruto) || bruto.v !== VERSAO_RASCUNHO_PEDIDO) return null;
    const { salvoEm, dados } = bruto;
    if (typeof salvoEm !== 'number' || !Number.isFinite(salvoEm)) return null;
    if (salvoEm > agora || agora - salvoEm > VALIDADE_RASCUNHO_PEDIDO_MS) return null;
    if (!dadosValidos(dados)) return null;
    return { salvoEm, dados };
  } catch {
    return null;
  }
}
