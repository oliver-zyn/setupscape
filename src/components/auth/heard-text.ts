/**
 * Para os testes: o texto que o leitor de tela ouve de um trecho do HTML do
 * servidor, do jeito mais estrito. Sai o que está em `aria-hidden` e cada
 * marca vira um espaço, como o Chromium faz entre o texto só para leitor de
 * tela (posição absoluta) e o que vem depois. Pontuação solta logo depois de
 * um elemento aparece com espaço antes ("…ponto com ?").
 */
export function heardText(html: string): string {
  return html
    .replace(/<span aria-hidden="true">[^<]*<\/span>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Espaço antes de ponto, vírgula, interrogação ou exclamação. */
export const SPACE_BEFORE_PUNCTUATION = /\s[.,?!]/;
