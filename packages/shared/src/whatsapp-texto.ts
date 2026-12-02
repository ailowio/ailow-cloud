// Helpers de formatação de mensagem do WhatsApp (sem Zod: vai para o navegador). Sintaxe oficial:
// https://faq.whatsapp.com/539178204879377 — *negrito*, _itálico_, ~tachado~, ```monoespaçado```, `código`, "- " lista, "> " citação.
// Fonte do WhatsApp é proporcional: nunca alinhe por largura fixa; separe blocos com linha em branco.

/** `*texto*`. O WhatsApp não fecha o negrito com espaço junto ao asterisco, então apara as pontas. */
export function negritoWhatsApp(texto: string): string {
  const t = texto.trim();
  return t ? `*${t}*` : '';
}

/** Junta blocos (cada um com suas linhas) separados por UMA linha em branco; ignora blocos vazios. */
export function blocosWhatsApp(blocos: string[][]): string {
  return blocos
    .map((linhas) => linhas.filter((l) => l !== ''))
    .filter((linhas) => linhas.length > 0)
    .map((linhas) => linhas.join('\n'))
    .join('\n\n');
}
