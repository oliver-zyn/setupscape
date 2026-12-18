/**
 * Número ou medida, na fonte mono: começa por algarismo e não tem palavra (`27"`, `144 Hz`, `90 × 40 cm`).
 * Contagem com palavra ("6 núcleos") e texto ("AM5") ficam na fonte do texto.
 */
export function isMeasure(text: string): boolean {
  const value = text.trim();
  return /^\d/.test(value) && !WORD.test(value);
}

/** Quatro minúsculas seguidas: uma palavra, e não uma unidade (Hz, GB, mm, cm). */
const WORD = /\p{Ll}{4,}/u;
