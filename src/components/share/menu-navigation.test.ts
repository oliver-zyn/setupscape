import { describe, expect, it } from "vitest";
import { menuKeyResult, openingForKey, openingIndex } from "./menu-navigation";

const LABELS = ["Story", "Feed"] as const;

describe("botão do menu, fechado", () => {
  it("seta para baixo abre no primeiro item; para cima, no último", () => {
    expect(openingForKey("ArrowDown")).toBe("first");
    expect(openingForKey("ArrowUp")).toBe("last");
    expect(openingIndex("first", 2)).toBe(0);
    expect(openingIndex("last", 2)).toBe(1);
  });

  it("Enter, Espaço e as outras teclas ficam com o clique do botão", () => {
    for (const key of ["Enter", " ", "Escape", "Tab", "s"]) {
      expect(openingForKey(key), key).toBeNull();
    }
  });

  it("menu vazio abre no índice zero, sem índice negativo", () => {
    expect(openingIndex("last", 0)).toBe(0);
  });
});

describe("menu aberto", () => {
  it("as setas andam e dão a volta nas pontas", () => {
    expect(menuKeyResult("ArrowDown", 0, LABELS)).toEqual({ kind: "focus", index: 1 });
    expect(menuKeyResult("ArrowDown", 1, LABELS)).toEqual({ kind: "focus", index: 0 });
    expect(menuKeyResult("ArrowUp", 0, LABELS)).toEqual({ kind: "focus", index: 1 });
    expect(menuKeyResult("ArrowUp", 1, LABELS)).toEqual({ kind: "focus", index: 0 });
  });

  it("Home e End vão ao primeiro e ao último", () => {
    expect(menuKeyResult("Home", 1, LABELS)).toEqual({ kind: "focus", index: 0 });
    expect(menuKeyResult("End", 0, LABELS)).toEqual({ kind: "focus", index: 1 });
  });

  it("Esc fecha e devolve o foco ao botão; Tab fecha e deixa o foco seguir", () => {
    expect(menuKeyResult("Escape", 0, LABELS)).toEqual({ kind: "close", returnFocus: true });
    expect(menuKeyResult("Tab", 1, LABELS)).toEqual({ kind: "close", returnFocus: false });
  });

  it("uma letra vai ao próximo item que começa com ela, sem caixa nem acento", () => {
    expect(menuKeyResult("f", 0, LABELS)).toEqual({ kind: "focus", index: 1 });
    expect(menuKeyResult("S", 1, LABELS)).toEqual({ kind: "focus", index: 0 });
    // A partir do atual: com dois itens que começam igual, a letra alterna entre eles.
    const labels = ["Écran", "Esboço", "Feed"];
    expect(menuKeyResult("e", 0, labels)).toEqual({ kind: "focus", index: 1 });
    expect(menuKeyResult("e", 1, labels)).toEqual({ kind: "focus", index: 0 });
  });

  it("letra sem item, outras teclas e menu vazio não fazem nada", () => {
    expect(menuKeyResult("x", 0, LABELS)).toEqual({ kind: "none" });
    expect(menuKeyResult("Enter", 0, LABELS)).toEqual({ kind: "none" });
    expect(menuKeyResult("Shift", 0, LABELS)).toEqual({ kind: "none" });
    expect(menuKeyResult("ArrowDown", 0, [])).toEqual({ kind: "none" });
    expect(menuKeyResult("Escape", 0, [])).toEqual({ kind: "close", returnFocus: true });
  });
});
