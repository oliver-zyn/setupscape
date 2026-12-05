/** O nome dividido em palavras, sem a pontuação das pontas: "(Black)," vira "Black". */
export function nameTokens(name: string): string[] {
  return name
    .split(/\s+/u)
    .map((token) => token.replace(/^[("'[{,;:—–-]+|[)"'\]},;:.!?—–-]+$/gu, ""))
    .filter((token) => token !== "");
}
