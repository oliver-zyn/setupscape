import { describe, expect, it } from "vitest";
import { SETUP_TITLE_MAX_LENGTH, isNormalizedSetupTitle, normalizeSetupTitle } from "./title";

describe("normalizeSetupTitle", () => {
  it("tira os espaços das pontas e junta os repetidos, inclusive tab e quebra de linha", () => {
    expect(normalizeSetupTitle("  Meu   setup\tde\njogo  ")).toEqual({
      ok: true,
      titulo: "Meu setup de jogo",
    });
    expect(normalizeSetupTitle("Estação noturna")).toEqual({
      ok: true,
      titulo: "Estação noturna",
    });
  });

  it("ausente, vazio ou só espaços é sem título", () => {
    for (const value of [null, undefined, "", "   ", "\n\t "]) {
      expect(normalizeSetupTitle(value), JSON.stringify(value)).toEqual({ ok: true, titulo: null });
    }
  });

  it("aceita até 60 caracteres, contando emoji como um", () => {
    expect(SETUP_TITLE_MAX_LENGTH).toBe(60);
    const max = "a".repeat(SETUP_TITLE_MAX_LENGTH);
    expect(normalizeSetupTitle(max)).toEqual({ ok: true, titulo: max });
    const emoji = "🎮".repeat(SETUP_TITLE_MAX_LENGTH);
    expect(normalizeSetupTitle(emoji)).toEqual({ ok: true, titulo: emoji });
    expect(normalizeSetupTitle(`  ${max}  `)).toEqual({ ok: true, titulo: max });
  });

  it("recusa mais de 60 caracteres", () => {
    expect(normalizeSetupTitle("a".repeat(61))).toEqual({ ok: false, reason: "too_long" });
    expect(normalizeSetupTitle("🎮".repeat(61))).toEqual({ ok: false, reason: "too_long" });
  });

  it("recusa caracteres de controle, de direção do texto e metades soltas de emoji", () => {
    const invalid = ["Meu\u0000setup", "a\u0007b", "a\u007Fb", "a\u009Bb", "abc‮fed", "a⁦b", "a\uD83Cb"];
    for (const value of invalid) {
      expect(normalizeSetupTitle(value), JSON.stringify(value)).toEqual({
        ok: false,
        reason: "invalid_chars",
      });
    }
  });

  it("recusa o que não é texto", () => {
    for (const value of [42, ["Meu setup"], { toString: () => "Meu setup" }, true]) {
      expect(normalizeSetupTitle(value)).toEqual({ ok: false, reason: "invalid_chars" });
    }
  });
});

describe("normalizeSetupTitle: título invisível", () => {
  it("recusa título que fica vazio na tela: só espaço de largura zero, word joiner, hífen opcional ou ZWJ", () => {
    const invisible = ["​", "​​", "⁠", "­", "‍", "️", " ​ ­ "];
    for (const value of invisible) {
      expect(normalizeSetupTitle(value), JSON.stringify(value)).toEqual({
        ok: false,
        reason: "invalid_chars",
      });
    }
  });

  it("aceita esses caracteres dentro de um título visível, inclusive o ZWJ dos emoji", () => {
    const family = "👨‍👩‍👧";
    for (const value of [`Meu ${family}`, family, "Meu​canto", "pa­lavra", "❤️"]) {
      expect(normalizeSetupTitle(value), JSON.stringify(value)).toEqual({ ok: true, titulo: value });
    }
  });
});

describe("isNormalizedSetupTitle", () => {
  it("só aceita o título como normalizeSetupTitle o deixaria", () => {
    expect(isNormalizedSetupTitle("Meu setup")).toBe(true);
    for (const value of ["", " Meu setup", "Meu  setup", "a".repeat(61), "a\u0000b", null, 1]) {
      expect(isNormalizedSetupTitle(value), JSON.stringify(value)).toBe(false);
    }
  });
});

describe("normalizeSetupTitle: bordas do limite e do texto", () => {
  const ACCENTED = "e\u0301"; // "é" com o acento combinado: 2 pontos de código.
  const FAMILY = "👨\u200D👩\u200D👧"; // 3 emoji ligados por ZWJ: 5 pontos de código.

  it("conta pontos de código: acento combinado conta 2, emoji com ZWJ conta cada parte", () => {
    const accents = ACCENTED.repeat(30);
    expect(Array.from(accents)).toHaveLength(60);
    expect(normalizeSetupTitle(accents)).toEqual({ ok: true, titulo: accents });
    expect(normalizeSetupTitle(`${accents}a`)).toEqual({ ok: false, reason: "too_long" });

    const families = FAMILY.repeat(12);
    expect(Array.from(families)).toHaveLength(60);
    expect(normalizeSetupTitle(families)).toEqual({ ok: true, titulo: families });
    expect(normalizeSetupTitle(`${families}🎮`)).toEqual({ ok: false, reason: "too_long" });
  });

  it("emoji, acento combinado e espaços misturados no limite exato: 60 passa, 61 não", () => {
    const mixed = `🎮 ${ACCENTED}`.repeat(15); // 15 × 4 = 60 pontos de código.
    expect(Array.from(mixed)).toHaveLength(60);
    expect(normalizeSetupTitle(mixed)).toEqual({ ok: true, titulo: mixed });
    expect(normalizeSetupTitle(`${mixed}!`)).toEqual({ ok: false, reason: "too_long" });
  });

  it("os espaços cortados e juntados não contam: 60 caracteres com espaços sobrando passam", () => {
    const words = "ab ".repeat(20).trim(); // 59 pontos.
    const padded = `   ${words.replaceAll(" ", "     ")}🎮   `;
    expect(normalizeSetupTitle(padded)).toEqual({ ok: true, titulo: `${words}🎮` });
  });

  it("só espaços de outros tipos (NBSP, espaço ideográfico, BOM) também é sem título", () => {
    for (const value of ["\u00A0\u00A0", "\u3000", "\uFEFF", " \u2003 \u2009 "]) {
      expect(normalizeSetupTitle(value), JSON.stringify(value)).toEqual({ ok: true, titulo: null });
    }
  });

  it("recusa todos os controles de direção do texto: RLO, LRO, LRE, RLE, PDF, LRI, RLI, FSI, PDI, LRM, RLM e ALM", () => {
    const bidi = [
      "\u202E", "\u202D", "\u202A", "\u202B", "\u202C",
      "\u2066", "\u2067", "\u2068", "\u2069", "\u200E", "\u200F", "\u061C",
    ];
    for (const char of bidi) {
      expect(normalizeSetupTitle(`Meu ${char}canto`), char.codePointAt(0)?.toString(16)).toEqual({
        ok: false,
        reason: "invalid_chars",
      });
    }
  });

  it("recusa caractere de controle mesmo no meio de um título que caberia", () => {
    for (const char of ["\u0001", "\u001B", "\u0085", "\u009F"]) {
      expect(normalizeSetupTitle(`Meu${char}canto`)).toEqual({ ok: false, reason: "invalid_chars" });
    }
  });

  it("HTML é texto comum: fica igual, sem escapar nem remover (quem mostra escapa)", () => {
    const html = `<script>alert("x")</script> & <b>oi</b>`;
    expect(normalizeSetupTitle(html)).toEqual({ ok: true, titulo: html });
    expect(isNormalizedSetupTitle(html)).toBe(true);
  });
});
