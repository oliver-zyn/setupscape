/**
 * Onde o foco precisa estar para os atalhos de tecla única (`V`, `L` e `\`)
 * agirem (WCAG 2.1.4): no palco da cena, nos painéis (colunas e gaveta) ou no
 * cabeçalho, que guarda os controles de vista e luz e o botão dos painéis.
 * Fora disso (rodapé, avisos, título, o `body` sem foco), a tecla não faz nada.
 */
export const SHORTCUT_SCOPE_ATTRIBUTE = "data-shortcut-scope";

export const SHORTCUT_SCOPE_SELECTOR = [
  "header",
  "aside",
  `[${SHORTCUT_SCOPE_ATTRIBUTE}]`,
].join(", ");

/** O que a regra precisa do alvo: só `closest`, como num elemento do DOM. */
export interface ScopeTarget {
  closest?: (selector: string) => unknown;
}

/** O alvo do evento está dentro de uma das raízes permitidas. */
export function isInShortcutScope(
  target: EventTarget | ScopeTarget | null,
  selector: string = SHORTCUT_SCOPE_SELECTOR,
): boolean {
  if (!target) {
    return false;
  }
  const { closest } = target as ScopeTarget;
  if (typeof closest !== "function") {
    return false;
  }
  return Boolean((target as { closest: (selector: string) => unknown }).closest(selector));
}
