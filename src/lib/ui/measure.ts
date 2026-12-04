/**
 * Número ou medida, que vai na fonte mono (Martian Mono): começa por um
 * algarismo e não tem palavra, como `27"`, `144 Hz`, `1920 × 1080`,
 * `16 GB GDDR6X`, `3.200 MT/s` ou `90 × 40 cm`. Contagem com palavra
 * ("6 núcleos", "2,5 slots") e texto ("AM5", "até 5,7 GHz") ficam na fonte
 * do texto: a mono é só para números, nunca para rótulos.
 */
export function isMeasure(text: string): boolean {
  const value = text.trim();
  return /^\d/.test(value) && !WORD.test(value);
}

/** Quatro minúsculas seguidas: uma palavra, e não uma unidade (Hz, GB, mm, cm). */
const WORD = /\p{Ll}{4,}/u;
