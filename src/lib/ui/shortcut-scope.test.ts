import { describe, expect, it } from "vitest";
import { isInShortcutScope, SHORTCUT_SCOPE_SELECTOR } from "./shortcut-scope";

function target(matches: readonly string[]) {
  return { closest: (selector: string) => (matches.includes(selector) ? {} : null) };
}

describe("isInShortcutScope", () => {
  it("vale dentro de uma das raízes", () => {
    expect(isInShortcutScope(target([SHORTCUT_SCOPE_SELECTOR]))).toBe(true);
    expect(isInShortcutScope(target(["#raiz"]), "#raiz")).toBe(true);
  });

  it("não vale fora delas", () => {
    expect(isInShortcutScope(target([]))).toBe(false);
  });

  it("não vale sem alvo ou com alvo que não é elemento", () => {
    expect(isInShortcutScope(null)).toBe(false);
    expect(isInShortcutScope({})).toBe(false);
  });

  it("o seletor cobre cabeçalho, painéis, palco e gaveta", () => {
    for (const part of ["header", "aside", "data-shortcut-scope"]) {
      expect(SHORTCUT_SCOPE_SELECTOR).toContain(part);
    }
  });

  it("o seletor lista cada raiz separada, sem raiz genérica como main, footer ou body", () => {
    const roots = SHORTCUT_SCOPE_SELECTOR.split(",").map((part) => part.trim());
    expect(roots).toEqual([
      "header",
      "aside",
      "[data-shortcut-scope]",
    ]);
  });

  it("um descendente profundo vale se algum ancestral for raiz; o rodapé e o body, não", () => {
    // Simula `closest` sobre a cadeia de ancestrais, casando por raiz do seletor.
    function node(ancestors: readonly string[]) {
      return {
        closest: (selector: string) =>
          selector
            .split(",")
            .map((part) => part.trim())
            .some((root) => ancestors.includes(root))
            ? {}
            : null,
      };
    }
    expect(isInShortcutScope(node(["button", "div", "aside", "body"]))).toBe(true);
    expect(isInShortcutScope(node(["canvas", "[data-shortcut-scope]", "main"]))).toBe(true);
    expect(isInShortcutScope(node(["div", "[data-shortcut-scope]"]))).toBe(true);
    expect(isInShortcutScope(node(["a", "header"]))).toBe(true);
    expect(isInShortcutScope(node(["a", "footer", "body"]))).toBe(false);
    expect(isInShortcutScope(node(["h1", "main", "body"]))).toBe(false);
    expect(isInShortcutScope(node(["body"]))).toBe(false);
  });
});
