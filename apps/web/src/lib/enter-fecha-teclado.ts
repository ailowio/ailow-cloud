/**
 * Tecla de ação do teclado (Enter / "ok" / "ir") fecha o teclado (S04 · A4).
 *
 * Em campo de uma linha, o Enter faz o que já fazia (enviar o formulário, "Entrar", etc.) e, logo depois, o campo
 * perde o foco: no celular isso baixa o teclado. Um ponto só, instalado em `main.tsx`; vale para telas futuras.
 * Fora da regra: textarea (Enter é quebra de linha), contenteditable, campo somente leitura (o `CampoData` usa Enter
 * para abrir o calendário), Shift+Enter e Enter de composição (IME/autocorreção: `isComposing` ou `key === 'Process'`).
 *
 * `enterkeyhint="done"` entra só nos campos que não definem o próprio (next/go/search/send ficam como a tela pediu);
 * é dica de rótulo da tecla (HTML Living Standard, "enterkeyhint"), o navegador pode ignorar.
 */

const SEM_TECLADO = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image', 'hidden', 'date', 'time', 'datetime-local', 'month', 'week']);

/** O mínimo de um elemento que a regra precisa (facilita o teste sem DOM). */
export interface AlvoLike {
  tagName: string;
  readOnly?: boolean;
  disabled?: boolean;
  getAttribute(nome: string): string | null;
  setAttribute?(nome: string, valor: string): void;
}

/** Campo de uma linha que abre teclado de texto/número/telefone/e-mail/busca/senha. */
export function ehCampoDeUmaLinha(alvo: AlvoLike | null | undefined): boolean {
  if (!alvo || alvo.tagName.toUpperCase() !== 'INPUT') return false;
  if (alvo.readOnly || alvo.disabled) return false;
  return !SEM_TECLADO.has((alvo.getAttribute('type') ?? 'text').toLowerCase());
}

export interface TeclaLike {
  key: string;
  shiftKey: boolean;
  isComposing?: boolean;
  target: AlvoLike | null;
}

/** `true` se esta tecla deve fechar o teclado depois do comportamento normal. */
export function deveFecharTeclado(e: TeclaLike): boolean {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return false;
  return ehCampoDeUmaLinha(e.target);
}

/** Põe `enterkeyhint="done"` se o campo não tiver o próprio; devolve `true` se alterou. */
export function aplicarEnterKeyHint(campo: AlvoLike): boolean {
  if (!ehCampoDeUmaLinha(campo) || !campo.setAttribute) return false;
  if (campo.getAttribute('enterkeyhint')) return false;
  campo.setAttribute('enterkeyhint', 'done');
  return true;
}

const SELETOR = 'input';

function varrer(raiz: ParentNode): void {
  for (const c of raiz.querySelectorAll<HTMLInputElement>(SELETOR)) aplicarEnterKeyHint(c);
}

/** Instala o fechamento do teclado e a dica da tecla; devolve a função que desfaz. */
export function instalarEnterFechaTeclado(): () => void {
  const aoTeclar = (e: KeyboardEvent) => {
    if (!deveFecharTeclado(e as unknown as TeclaLike)) return;
    const alvo = e.target as HTMLElement;
    // Depois do envio/avanço que o Enter já provoca; só tira o foco se ele ainda estiver aqui.
    window.setTimeout(() => {
      if (document.activeElement === alvo) alvo.blur();
    }, 0);
  };
  document.addEventListener('keydown', aoTeclar);

  varrer(document);
  const obs = new MutationObserver((muds) => {
    for (const m of muds) {
      if (m.type === 'attributes') {
        aplicarEnterKeyHint(m.target as unknown as AlvoLike);
        continue;
      }
      for (const n of m.addedNodes) {
        if (!(n instanceof HTMLElement)) continue;
        if (n.matches(SELETOR)) aplicarEnterKeyHint(n as unknown as AlvoLike);
        varrer(n);
      }
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['type', 'enterkeyhint'] });
  return () => {
    document.removeEventListener('keydown', aoTeclar);
    obs.disconnect();
  };
}
