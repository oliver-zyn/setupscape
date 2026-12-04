import { describe, expect, it } from "vitest";
import { disableGlass } from "./scene-quality";

/** Estilo inline falso: guarda as propriedades num mapa. */
function inlineStyle() {
  const properties = new Map<string, string>();
  return {
    properties,
    setProperty: (name: string, value: string | null) => {
      properties.set(name, value ?? "");
    },
    removeProperty: (name: string) => {
      const previous = properties.get(name) ?? "";
      properties.delete(name);
      return previous;
    },
  };
}

describe("vidro fosco no nível baixo", () => {
  it("tira o desfoque e põe o fundo sólido da superfície, como sem backdrop-filter", () => {
    const style = inlineStyle();
    disableGlass(style);
    expect(style.properties.get("--glass-filter")).toBe("none");
    expect(style.properties.get("--color-glass")).toBe("var(--color-surface)");
  });

  it("desfazer devolve o vidro do tema", () => {
    const style = inlineStyle();
    const restore = disableGlass(style);
    restore();
    expect(style.properties.size).toBe(0);
  });
});
