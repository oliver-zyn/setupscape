import { collapseSpaces } from "./text";

/**
 * Caracteres que as fontes estáticas da imagem Open Graph desenham (subconjunto latino, sem o hífen suave). Com
 * outro, o `ImageResponse` baixaria uma fonte do Google Fonts na hora; o site não baixa nada.
 */
const SUPPORTED_CHAR =
  /[\u0020-\u007E\u00A0-\u00AC\u00AE-\u00FF\u0102\u0131\u0152\u0153\u02BC\u02C6\u02DA\u02DC\u2013\u2014\u2018-\u201A\u201C-\u201E\u2022\u2026\u2032\u2033\u2039\u203A\u2044\u20AC\u2122\u2191\u2193\u2212\u2215]/u;

/** Marcas que a decomposição NFKD separa da letra (acentos combinados). */
const COMBINING_MARK = /\p{M}/u;

/** Maior texto que vai para a imagem Open Graph (o resto já sairia cortado). */
export const MAX_OG_TEXT_LENGTH = 120;

/** Texto para a imagem Open Graph: o que a fonte não desenha vira a letra base (ḃ → b) ou sai; longo acaba em "…". */
export function toOgText(text: string): string {
  // NFC antes: "e" + acento combinado vira "é", que a fonte tem.
  const kept = Array.from(text.normalize("NFC"), (char) =>
    SUPPORTED_CHAR.test(char) ? char : supportedBase(char),
  ).join("");
  const clean = collapseSpaces(kept);
  const chars = Array.from(clean);
  return chars.length <= MAX_OG_TEXT_LENGTH
    ? clean
    : `${chars.slice(0, MAX_OG_TEXT_LENGTH - 1).join("").trimEnd()}…`;
}

function supportedBase(char: string): string {
  if (/\s/u.test(char)) return " ";
  return Array.from(char.normalize("NFKD"))
    .filter((part) => !COMBINING_MARK.test(part) && SUPPORTED_CHAR.test(part))
    .join("");
}
