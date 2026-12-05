/**
 * Passo do título da página do setup. Até `LONG_HEADING_CHARS` caracteres,
 * o passo grande da tela (no computador, "Setup compartilhado" e títulos de
 * até ~28 caracteres numa linha ao lado das ações; mais longos quebram em
 * duas). Acima disso, um passo menor, para nenhum título passar de duas
 * linhas nem precisar de reticências (o título vai até 60 caracteres).
 */
export type HeadingSize = "grande" | "longo";

export const LONG_HEADING_CHARS = 44;

/** Conta caracteres como a pessoa vê (emoji e acentos combinados contam um). */
const SEGMENTER = new Intl.Segmenter("pt-BR", { granularity: "grapheme" });

export function headingSize(heading: string): HeadingSize {
  const length = Array.from(SEGMENTER.segment(heading.trim())).length;
  return length > LONG_HEADING_CHARS ? "longo" : "grande";
}
