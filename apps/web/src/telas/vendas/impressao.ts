import { formatarData, hojeEmSaoPaulo, horaEmSaoPaulo } from '../../lib/datas';

/** VP-C3 / D-V10: formatos de impressão do comprovante. */
export type FormatoImpressao = 'a4' | 'termica';

export function rotuloDoFormato(f: FormatoImpressao): string {
  return f === 'a4' ? 'A4 (folha inteira)' : 'Térmica 80 mm';
}

/** "Tamanho: M · Cor: Azul" (D-V5). */
export function caracteristicasDoItem(i: { tamanho: string; cor: string }): string {
  return `Tamanho: ${i.tamanho} · Cor: ${i.cor}`;
}

/** "01/12/2026 às 22:30" no relógio de São Paulo (nunca `criado_em.slice`, que é UTC). */
export function dataHoraDaVenda(iso: string): string {
  return `${formatarData(hojeEmSaoPaulo(new Date(iso)))} às ${horaEmSaoPaulo(iso)}`;
}

/** `@page` não aceita condição por atributo: o CSS da página entra num <style> só durante a impressão. */
export function cssDaPagina(f: FormatoImpressao, alturaMm?: number): string {
  if (f === 'a4') return '@page { size: A4; margin: 15mm; }';
  // O Chromium (page.pdf) não entende `80mm auto` e cai em Carta: com a altura medida a página sai com 80 mm certos.
  return `@page { size: 80mm ${alturaMm === undefined ? 'auto' : `${alturaMm}mm`}; margin: 3mm; }`;
}

/** Altura da folha térmica (74 mm de largura útil, fonte de 9 pt), medida fora da tela, em mm, com folga. */
function alturaTermicaMm(): number {
  const el = document.querySelector<HTMLElement>('.folha-impressao');
  if (!el) return 200;
  const antes = el.style.cssText;
  el.style.cssText = 'display:block;position:absolute;visibility:hidden;width:74mm;font:9pt Arial,Helvetica,sans-serif;line-height:1.35';
  const px = el.scrollHeight;
  el.style.cssText = antes;
  return Math.max(60, Math.ceil((px * 25.4) / 96) + 6 + 10);
}

const ID_ESTILO = 'ailow-pagina-impressao';

/** Marca o formato no <html>, injeta o `@page` e chama `imprimir`; desfaz tudo no `afterprint`. */
export function imprimirNoFormato(f: FormatoImpressao, aoTerminar: () => void, imprimir: () => void = () => window.print()): void {
  const raiz = document.documentElement;
  raiz.setAttribute('data-impressao', f);
  const estilo = document.createElement('style');
  estilo.id = ID_ESTILO;
  estilo.textContent = cssDaPagina(f, f === 'termica' ? alturaTermicaMm() : undefined);
  document.head.appendChild(estilo);
  window.addEventListener(
    'afterprint',
    () => {
      raiz.removeAttribute('data-impressao');
      estilo.remove();
      aoTerminar();
    },
    { once: true },
  );
  imprimir();
}
