/**
 * Sem barra de senhas/cartões/endereços do teclado fora do login (S02 · A2).
 *
 * Por que `autocomplete="off"` não bastou (fontes lidas em 01/12/2026):
 * - HTML Living Standard (form-control-infrastructure, "autofill"): `off` diz que o navegador "should not" oferecer
 *   valores antigos; é um pedido, não uma garantia. Valor que não é `on`/`off` nem token de preenchimento é inválido.
 * - MDN (HTML/Attributes/autocomplete): "browsers may also ignore autocomplete=off on login fields"; e valores
 *   inválidos/inventados fazem o navegador "não casar o campo com nenhuma finalidade conhecida", logo sem sugestão
 *   relevante (MDN desaconselha por acessibilidade/WCAG 1.3.5; aqui é decisão do Pedro: preencher só no login).
 * - Chromium (components/autofill/README.md): o atributo `autocomplete` "trumps local heuristics and crowd sourcing
 *   (except off)": com `off` o Chrome continua rodando as heurísticas (nome, rótulo, id) e ainda classifica o campo
 *   como endereço/cartão. Time do Chrome já anunciou que ignora `off` em senha (chromium-dev, "PSA: Ignoring
 *   autocomplete='off'"); para endereço/cartão em celular só há relatos, sem documento oficial.
 * Não documentado (heurística observada): trocar `off` por um token desconhecido faz o Chrome tratar o campo como
 * "sem tipo" e não abrir a barra. Só o celular do Pedro confirma.
 *
 * Aqui: um ponto só. Todo campo de texto fora do login recebe um token que o navegador não reconhece; o login
 * (`username` + `current-password` no mesmo formulário) fica como está. Valem também os campos que as telas
 * criarem no futuro (MutationObserver), sem tocar tela por tela.
 */

export const TOKEN_SEM_SUGESTAO = 'ailow-sem-sugestao';

/** O mínimo de um campo que a regra precisa (facilita o teste sem DOM). */
export interface CampoLike {
  tagName: string;
  getAttribute(nome: string): string | null;
  setAttribute(nome: string, valor: string): void;
  form?: { querySelector(seletor: string): unknown } | null;
}

const SEM_TEXTO = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image', 'hidden']);

function ehDeLogin(campo: CampoLike, token: string): boolean {
  if (token === 'username') return true;
  // Senha só é "do login" quando o mesmo formulário tem o campo de usuário (Entrar); "Sua senha" de um modal não.
  if (token === 'current-password') return !!campo.form?.querySelector('[autocomplete~="username"]');
  return false;
}

/** Marca o campo como "sem sugestão" se for o caso; devolve `true` se alterou o atributo. */
export function marcarSemSugestao(campo: CampoLike): boolean {
  const tag = campo.tagName.toUpperCase();
  if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return false;
  if (tag === 'INPUT' && SEM_TEXTO.has((campo.getAttribute('type') ?? 'text').toLowerCase())) return false;
  const atual = (campo.getAttribute('autocomplete') ?? '').trim().toLowerCase();
  if (atual === TOKEN_SEM_SUGESTAO || ehDeLogin(campo, atual)) return false;
  campo.setAttribute('autocomplete', TOKEN_SEM_SUGESTAO);
  return true;
}

const SELETOR = 'input, textarea, select';

function varrer(raiz: ParentNode): void {
  for (const c of raiz.querySelectorAll<HTMLElement>(SELETOR)) marcarSemSugestao(c as unknown as CampoLike);
}

/** Varre o documento e acompanha campos novos e mudanças do atributo `autocomplete`. Devolve a função que desfaz. */
export function instalarSemSugestao(): () => void {
  varrer(document);
  const obs = new MutationObserver((muds) => {
    for (const m of muds) {
      if (m.type === 'attributes') {
        marcarSemSugestao(m.target as unknown as CampoLike);
        continue;
      }
      for (const n of m.addedNodes) {
        if (!(n instanceof HTMLElement)) continue;
        if (n.matches(SELETOR)) marcarSemSugestao(n as unknown as CampoLike);
        varrer(n);
      }
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['autocomplete', 'type'] });
  return () => obs.disconnect();
}
