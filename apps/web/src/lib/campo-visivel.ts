/**
 * Campo focado sempre visível acima do teclado (S01 · A1).
 *
 * Por que só o `interactive-widget=resizes-content` (T01/#49) falhava "às vezes": o Chrome rola o campo para a vista
 * UMA vez, no instante do foco, antes de o teclado terminar de abrir; se o campo já estava focado (teclado fechado
 * com Enter/Voltar e novo toque), ou se o teclado encolhe a área depois da rolagem, o campo fica atrás do teclado.
 * Navegadores sem suporte a `interactive-widget` (iOS, Firefox) também não rolam.
 *
 * Aqui: ao focar/tocar num campo de texto e a cada mudança de tamanho da janela/`visualViewport` enquanto um campo
 * está focado, rola o contêiner de rolagem mais próximo até o campo ficar inteiro na área visível.
 */

const CAMPOS = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';
const SEM_TECLADO = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image', 'hidden']);
const MARGEM = 12;
/** Atrasos (ms) depois do foco: o teclado anima por ~300 ms e a janela pode redimensionar mais de uma vez. */
const ATRASOS = [0, 120, 300, 600];
/** Foco até esta idade (ms) depois de um toque/tecla conta como "do usuário". */
const JANELA_ENTRADA_MS = 500;

function ehCampoDeTexto(el: EventTarget | null): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !el.matches(CAMPOS)) return false;
  return !(el instanceof HTMLInputElement && SEM_TECLADO.has(el.type));
}

/** Retângulo visível da janela (descontando o teclado, quando o navegador o reporta em `visualViewport`). */
function areaVisivel(): { topo: number; fim: number } {
  const vv = window.visualViewport;
  const topo = vv ? vv.offsetTop : 0;
  const altura = vv ? vv.height : window.innerHeight;
  return { topo, fim: topo + altura };
}

function rolavel(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/** Leva o campo para dentro da área visível; não faz nada se já estiver inteiro dentro. */
export function garantirCampoVisivel(el: HTMLElement): void {
  const area = areaVisivel();
  const alvo = rolavel(el);
  const limite = alvo?.getBoundingClientRect();
  const topo = Math.max(area.topo, limite?.top ?? area.topo) + MARGEM;
  const fim = Math.min(area.fim, limite?.bottom ?? area.fim) - MARGEM;
  const r = el.getBoundingClientRect();
  if (r.top >= topo && r.bottom <= fim) return;
  const delta = r.top < topo ? r.top - topo : r.bottom - fim;
  if (alvo) {
    alvo.scrollTop += delta;
  } else {
    window.scrollBy(0, delta);
  }
}

export function instalarCampoVisivel(): () => void {
  let timers: number[] = [];
  const limpar = () => {
    for (const t of timers) window.clearTimeout(t);
    timers = [];
  };
  const agendar = (el: HTMLElement) => {
    limpar();
    timers = ATRASOS.map((ms) => window.setTimeout(() => {
      if (document.activeElement === el) garantirCampoVisivel(el);
    }, ms));
  };
  // Só foco vindo do usuário (toque, clique, Tab): foco por código (ex.: abrir um formulário já com o campo
  // focado) não deve mover a rolagem por baixo da tela.
  let ultimaEntrada = Number.NEGATIVE_INFINITY;
  const registrarEntrada = () => {
    ultimaEntrada = performance.now();
  };
  const aoFocar = (e: FocusEvent) => {
    if (ehCampoDeTexto(e.target) && performance.now() - ultimaEntrada < JANELA_ENTRADA_MS) agendar(e.target);
  };
  // Campo que já estava focado (teclado fechado por Enter/Voltar) não dispara `focusin` no novo toque.
  const aoTocar = (e: Event) => {
    if (ehCampoDeTexto(e.target) && document.activeElement === e.target) agendar(e.target);
  };
  const aoRedimensionar = () => {
    const ativo = document.activeElement;
    if (ehCampoDeTexto(ativo)) agendar(ativo);
  };
  for (const tipo of ['pointerdown', 'touchstart', 'keydown']) document.addEventListener(tipo, registrarEntrada, true);
  document.addEventListener('focusin', aoFocar);
  document.addEventListener('pointerup', aoTocar, true);
  window.addEventListener('resize', aoRedimensionar);
  window.visualViewport?.addEventListener('resize', aoRedimensionar);
  window.visualViewport?.addEventListener('scroll', aoRedimensionar);
  return () => {
    limpar();
    for (const tipo of ['pointerdown', 'touchstart', 'keydown']) document.removeEventListener(tipo, registrarEntrada, true);
    document.removeEventListener('focusin', aoFocar);
    document.removeEventListener('pointerup', aoTocar, true);
    window.removeEventListener('resize', aoRedimensionar);
    window.visualViewport?.removeEventListener('resize', aoRedimensionar);
    window.visualViewport?.removeEventListener('scroll', aoRedimensionar);
  };
}
