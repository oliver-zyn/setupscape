/**
 * Largura do texto em pixels na fonte dada (formato do `font` do canvas 2D).
 * No navegador é o `measureText` do canvas; nos testes, uma conta simples.
 */
export type MeasureText = (text: string, font: string) => number;

export const ELLIPSIS = "…";

/** Espaços repetidos, tabs e quebras viram um espaço só. */
export function collapseSpaces(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** O texto, se couber em `maxWidth`; senão, o maior começo dele que cabe com "…". */
export function fitText(text: string, maxWidth: number, font: string, measure: MeasureText): string {
  const clean = collapseSpaces(text);
  return measure(clean, font) <= maxWidth ? clean : ellipsize(clean, maxWidth, font, measure);
}

/** O texto cabe inteiro, sem "…", em até `maxLines` linhas de `maxWidth`. */
export function fitsInLines(
  text: string,
  maxWidth: number,
  maxLines: number,
  font: string,
  measure: MeasureText,
): boolean {
  return wrapText(text, maxWidth, Number.POSITIVE_INFINITY, font, measure).length <= maxLines;
}

/**
 * Quebra o texto em linhas de até `maxWidth`, nos espaços. Palavra mais larga
 * que a linha é cortada onde couber. Passando de `maxLines`, a última linha
 * termina em "…" (ou sai, se nem as reticências cabem): nunca há linha vazia.
 */
export function wrapText(
  text: string,
  maxWidth: number,
  maxLines: number,
  font: string,
  measure: MeasureText,
): string[] {
  const fits = (candidate: string) => measure(candidate, font) <= maxWidth;
  const clean = collapseSpaces(text);
  const lines: string[] = [];
  let current = "";
  for (const word of clean.split(" ").filter(Boolean)) {
    const joined = current === "" ? word : `${current} ${word}`;
    if (fits(joined)) {
      current = joined;
      continue;
    }
    if (current !== "") lines.push(current);
    current = word;
    while (current !== "" && !fits(current)) {
      const head = longestFittingPrefix(current, fits);
      lines.push(head);
      current = current.slice(head.length);
    }
  }
  if (current !== "") lines.push(current);
  if (lines.length <= maxLines) return lines;
  if (maxLines < 1) return [];
  const kept = lines.slice(0, maxLines - 1);
  // A última linha recebe todo o resto do texto, a partir de onde ela começa.
  let position = 0;
  for (const line of kept) position = clean.indexOf(line, position) + line.length;
  const last = ellipsize(clean.slice(position).trimStart(), maxWidth, font, measure);
  return last === "" ? kept : [...kept, last];
}

/** Sempre termina em "…": o maior começo do texto que cabe junto dela. */
function ellipsize(text: string, maxWidth: number, font: string, measure: MeasureText): string {
  const chars = Array.from(text);
  const withEllipsis = (count: number) => `${chars.slice(0, count).join("").trimEnd()}${ELLIPSIS}`;
  // Busca binária pelo maior número de caracteres que ainda cabe.
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (measure(withEllipsis(middle), font) <= maxWidth) low = middle;
    else high = middle - 1;
  }
  return low === 0 && measure(ELLIPSIS, font) > maxWidth ? "" : withEllipsis(low);
}

/** Pelo menos um caractere, mesmo que nem ele caiba: a quebra sempre avança. */
function longestFittingPrefix(word: string, fits: (text: string) => boolean): string {
  const chars = Array.from(word);
  let count = 1;
  while (count < chars.length && fits(chars.slice(0, count + 1).join(""))) count += 1;
  return chars.slice(0, count).join("");
}
