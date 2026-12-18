/**
 * Passo do título da página do setup: o grande até `LONG_HEADING_CHARS` caracteres; acima, um menor, para
 * nenhum título passar de duas linhas (ele vai até 60 caracteres).
 */
export type HeadingSize = "grande" | "longo";

export const LONG_HEADING_CHARS = 44;

/** Conta caracteres como a pessoa vê (emoji e acentos combinados contam um). */
const SEGMENTER = new Intl.Segmenter("pt-BR", { granularity: "grapheme" });

export function headingSize(heading: string): HeadingSize {
  const length = Array.from(SEGMENTER.segment(heading.trim())).length;
  return length > LONG_HEADING_CHARS ? "longo" : "grande";
}
