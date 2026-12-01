import { notifications } from '@mantine/notifications';

/** Duração padrão do toast de erro (ms). */
const DURACAO_PADRAO_MS = 6000;

/**
 * UXM-04: erro de senha/PIN/formulário aparece como toast (no topo, ver main.tsx), nunca como bloco que
 * empurra a tela ou o teclado. Um toast por vez: o novo substitui o anterior (toques repetidos não empilham).
 * `duracaoMs` é opcional (VN-A4: o aviso de estoque dura 5 s).
 */
export function avisarErro(mensagem: string, duracaoMs: number = DURACAO_PADRAO_MS): void {
  notifications.clean();
  notifications.show({ message: mensagem, color: 'red', autoClose: duracaoMs });
}
