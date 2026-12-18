/**
 * Para os testes: o texto que o leitor de tela ouve de um trecho do HTML do servidor. Sai o `aria-hidden` e cada
 * marca vira um espaço, como o Chromium faz.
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
