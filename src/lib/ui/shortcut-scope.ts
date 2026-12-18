/**
 * Onde o foco precisa estar para os atalhos de tecla única agirem (WCAG 2.1.4): palco, painéis ou cabeçalho.
 * Fora disso, a tecla não faz nada.
 */
const SHORTCUT_SCOPE_ATTRIBUTE = "data-shortcut-scope";

export const SHORTCUT_SCOPE_SELECTOR = [
  "header",
  "aside",
  `[${SHORTCUT_SCOPE_ATTRIBUTE}]`,
].join(", ");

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
