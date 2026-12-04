/**
 * Nome de cada grupo de variantes do catálogo carregado. As peças de um grupo
 * podem escrever a série de jeitos diferentes ("DARK BASE" e "Dark Base",
 * "MOD-3" e "MOD3"), mas o grupo tem um nome só, o mesmo na busca, no painel,
 * na lista de peças, no card e na página pública, qualquer que seja a opção
 * escolhida. O repositório registra os nomes ao carregar o catálogo; o
 * navegador recebe o nome pronto em `nome_grupo`.
 *
 * Fica no globalThis, como os adaptadores (src/lib/server/repositories.ts): as
 * rotas, as páginas e a imagem do link podem ser pacotes diferentes no mesmo
 * processo e precisam ver os mesmos nomes.
 */
const GROUP_NAMES_KEY = Symbol.for("setupscape.groupNames");

function groupNames(): Map<string, string> {
  const holder = globalThis as typeof globalThis & { [GROUP_NAMES_KEY]?: Map<string, string> };
  holder[GROUP_NAMES_KEY] ??= new Map();
  return holder[GROUP_NAMES_KEY];
}

/** O nome registrado do grupo, ou `undefined` se nenhum catálogo carregado tem o grupo. */
export function registeredGroupName(groupKey: string): string | undefined {
  return groupNames().get(groupKey);
}

/** Guarda os nomes; um catálogo carregado de novo troca os dos grupos que ele tem. */
export function setGroupNames(entries: Iterable<readonly [string, string]>): void {
  const names = groupNames();
  for (const [groupKey, name] of entries) names.set(groupKey, name);
}

/**
 * Só para testes: esvazia o registro, como no navegador, que não carrega o
 * catálogo. Os nomes registrados valem para o processo inteiro (e para os
 * testes seguintes do mesmo arquivo).
 */
export function clearGroupNamesForTests(): void {
  groupNames().clear();
}

/**
 * A grafia mais comum entre as peças do grupo. No empate, a com menos
 * maiúsculas ("Dark Base" antes de "DARK BASE") e depois a ordem dos
 * caracteres: o resultado não depende da ordem das peças.
 */
export function pickGroupName(spellings: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const spelling of spellings) counts.set(spelling, (counts.get(spelling) ?? 0) + 1);
  const [best] = [...counts].sort(
    ([a, countA], [b, countB]) =>
      countB - countA || capitals(a) - capitals(b) || (a < b ? -1 : a > b ? 1 : 0),
  );
  return best?.[0] ?? "";
}

function capitals(text: string): number {
  return (text.match(/\p{Lu}/gu) ?? []).length;
}
