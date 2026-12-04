/**
 * Cores escritas nos nomes da base, normalizadas para exibir: "Black /
 * Silver", "Black Silver" e "BLACK SILVER" viram todas "Black / Silver".
 * Só leitura do nome: a cor aplicada no modelo continua em `params_3d.cor`.
 */
const COLOR_WORDS: ReadonlyMap<string, string> = new Map([
  ["black", "Black"],
  ["white", "White"],
  ["silver", "Silver"],
  ["gray", "Gray"],
  ["grey", "Gray"],
  ["red", "Red"],
  ["blue", "Blue"],
  ["green", "Green"],
  ["yellow", "Yellow"],
  ["gold", "Gold"],
  ["orange", "Orange"],
  ["pink", "Pink"],
  ["purple", "Purple"],
  ["brown", "Brown"],
  ["beige", "Beige"],
]);

/** Palavra que só acompanha uma cor ("Matte Black"). */
const COLOR_MODIFIERS: ReadonlyMap<string, string> = new Map([["matte", "Matte"]]);

function lowerWithoutAccents(word: string): string {
  return word.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase();
}

/** Letras e números da palavra, em minúsculas: "BLACK/" vira "black". */
export function foldWord(word: string): string {
  return lowerWithoutAccents(word).replace(/[^\p{L}\p{N}]+/gu, "");
}

/**
 * Como `foldWord`, mas guarda o "+" e o "-" no fim da palavra, que mudam a
 * peça: "V9" e "V9 +", "Pro" e "Pro+", "Model O" e "Model O-" não são a
 * mesma. Vale para chaves e comparações.
 */
export function keyWord(word: string): string {
  const folded = lowerWithoutAccents(word);
  const key = folded.replace(/[^\p{L}\p{N}+]+/gu, "");
  return /[\p{L}\p{N}]-$/u.test(folded) ? `${key}-` : key;
}

/** Nome da cor normalizado, ou `undefined` se a palavra não é cor. */
export function colorWord(word: string): string | undefined {
  return COLOR_WORDS.get(foldWord(word));
}

export function isColorModifier(word: string): boolean {
  return COLOR_MODIFIERS.has(foldWord(word));
}

/**
 * Junta palavras de cor numa etiqueta só, sem repetir: ["BLACK", "Silver"]
 * vira "Black / Silver"; "Matte" fica colado à cor seguinte.
 */
export function colorLabel(words: readonly string[]): string | undefined {
  const colors: string[] = [];
  let modifier = "";
  for (const word of words) {
    const modifierName = COLOR_MODIFIERS.get(foldWord(word));
    if (modifierName) {
      modifier = `${modifierName} `;
      continue;
    }
    const color = colorWord(word);
    if (!color) continue;
    const name = `${modifier}${color}`;
    modifier = "";
    if (!colors.includes(name)) colors.push(name);
  }
  return colors.length > 0 ? colors.join(" / ") : undefined;
}
