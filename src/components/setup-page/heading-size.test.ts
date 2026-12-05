import { describe, expect, it } from "vitest";
import { headingSize, LONG_HEADING_CHARS } from "./heading-size";

describe("headingSize", () => {
  it("o título padrão e os curtos ficam no passo grande", () => {
    expect(headingSize("Setup compartilhado")).toBe("grande");
    expect(headingSize("Meu canto gamer de madrugada")).toBe("grande");
    expect(headingSize("x".repeat(LONG_HEADING_CHARS))).toBe("grande");
  });

  it("acima do limite, o passo menor", () => {
    expect(headingSize("x".repeat(LONG_HEADING_CHARS + 1))).toBe("longo");
    expect(headingSize("Estação de trabalho e jogos com dois monitores e luz azul")).toBe("longo");
  });

  it("conta o que a pessoa vê: emoji e acento combinado valem um, espaços das pontas não contam", () => {
    expect(headingSize(`${"🎮 Café ".repeat(5).trim()}`)).toBe("grande");
    expect(headingSize(`   ${"a".repeat(LONG_HEADING_CHARS)}   `)).toBe("grande");
  });
});
