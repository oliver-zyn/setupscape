import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { disableGlass, disableMotion } from "./scene-quality";

const GLOBALS = readFileSync(fileURLToPath(new URL("../../app/globals.css", import.meta.url)), "utf8");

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
  it("tira o desfoque e põe os dois vidros na superfície lisa, como sem backdrop-filter", () => {
    const style = inlineStyle();
    disableGlass(style);
    expect(Object.fromEntries(style.properties)).toEqual({
      "--glass-filter": "none",
      "--color-glass": "var(--color-raised)",
      "--color-glass-strong": "var(--color-raised)",
    });
  });

  it("troca os mesmos tokens que o globals.css troca sem backdrop-filter", () => {
    const style = inlineStyle();
    disableGlass(style);
    const fallback = GLOBALS.slice(GLOBALS.indexOf("@supports not ((backdrop-filter"));
    const block = fallback.slice(0, fallback.search(/\}\s*\}/));
    for (const name of ["--color-glass", "--color-glass-strong"]) {
      expect(block, name).toContain(`${name}: ${style.properties.get(name)};`);
    }
  });

  it("desfazer devolve o vidro do tema", () => {
    const style = inlineStyle();
    const restore = disableGlass(style);
    restore();
    expect(style.properties.size).toBe(0);
  });
});

describe("movimento no nível baixo", () => {
  /** Corpo do `:root` dentro do `prefers-reduced-motion` do globals.css. */
  function reducedMotionTokens(): Map<string, string> {
    const start = GLOBALS.indexOf("@media (prefers-reduced-motion: reduce)");
    const open = GLOBALS.indexOf("{", GLOBALS.indexOf(":root", start));
    const body = GLOBALS.slice(open + 1, GLOBALS.indexOf("}", open));
    return new Map(
      [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name ?? "", value ?? ""]),
    );
  }

  it("zera os mesmos tokens que o globals.css zera com menos movimento, o pulso junto", () => {
    const style = inlineStyle();
    disableMotion(style);
    const reduced = reducedMotionTokens();
    expect(reduced.size).toBeGreaterThan(4);
    expect(Object.fromEntries(style.properties)).toEqual(Object.fromEntries(reduced));
    expect(style.properties.get("--dur-pulse")).toBe("0ms");
    expect(style.properties.get("--dur-panel")).toBe("0ms");
    expect(style.properties.get("--shift")).toBe("0px");
  });

  it("desfazer devolve o movimento do tema", () => {
    const style = inlineStyle();
    const restore = disableMotion(style);
    restore();
    expect(style.properties.size).toBe(0);
  });
});
