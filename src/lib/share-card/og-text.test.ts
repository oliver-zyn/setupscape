import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CARD_TYPEFACES } from "./card-style";
import { readFontMetrics } from "./font-metrics";
import { MAX_OG_TEXT_LENGTH, toOgText } from "./og-text";

const FONTS_DIR = fileURLToPath(new URL("../../app/fonts/", import.meta.url));

describe("toOgText", () => {
  it("mantém os acentos do português e a pontuação comum", () => {
    const text = "Placa de vídeo · Memória ção ã õ é ê Ç × – — “aspas” ™ ®";
    expect(toOgText(text)).toBe(text);
  });

  it("junta acento combinado à letra", () => {
    expect(toOgText("Pôster e\u0301")).toBe("Pôster é");
  });

  it("tira o que a fonte não desenha, sem deixar espaço sobrando", () => {
    expect(toOgText("T-Force DELTAα RGB")).toBe("T-Force DELTA RGB");
    expect(toOgText("Setup 🎮 gamer")).toBe("Setup gamer");
    expect(toOgText("显卡 RTX")).toBe("RTX");
  });

  it("troca pela letra base quando existe", () => {
    expect(toOgText("ḃ ﬁ")).toBe("b fi");
  });

  it("junta espaços e quebras de linha", () => {
    expect(toOgText("  Ryzen\t7\n7800X3D  ")).toBe("Ryzen 7 7800X3D");
  });

  it("encurta texto longo com reticências", () => {
    const result = toOgText("a".repeat(200));
    expect(Array.from(result)).toHaveLength(MAX_OG_TEXT_LENGTH);
    expect(result.endsWith("…")).toBe(true);
  });

  it("só deixa passar caracteres que todas as fontes da imagem do link têm", () => {
    const fonts = CARD_TYPEFACES.map(
      (face) => readFontMetrics(readFileSync(path.join(FONTS_DIR, face.ogFile))).codePoints,
    );
    const kept: number[] = [];
    for (let codePoint = 0x20; codePoint <= 0x2fff; codePoint += 1) {
      const char = String.fromCodePoint(codePoint);
      if (toOgText(`a${char}a`) === `a${char}a`) kept.push(codePoint);
    }
    expect(kept.length).toBeGreaterThan(200);
    for (const covered of fonts) {
      expect(kept.filter((codePoint) => !covered.has(codePoint))).toEqual([]);
    }
  });
});

describe("toOgText: casos de borda", () => {
  it("mantém todas as letras acentuadas do português e o ç", () => {
    const text = "á à â ã é ê í ó ô õ ú ü ç Á À Â Ã É Ê Í Ó Ô Õ Ú Ü Ç";
    expect(toOgText(text)).toBe(text);
  });

  it("ç e ã decompostos (NFD) voltam inteiros", () => {
    expect(toOgText("Ação")).toBe("Ação");
  });

  it("tira emoji com variação, tom de pele e ZWJ sem deixar resto invisível", () => {
    expect(toOgText("Setup ❤️ 👍🏽 👨‍👩‍👧 🇧🇷 gamer")).toBe("Setup gamer");
  });

  it("texto só de emoji ou só de espaços vira vazio", () => {
    expect(toOgText("🎮🎧")).toBe("");
    expect(toOgText(" \t\n ")).toBe("");
    expect(toOgText("")).toBe("");
  });

  it("tira caracteres de controle e invisíveis", () => {
    expect(toOgText("Mouse\u0000\u0007\u001F sem fio\u007F")).toBe("Mouse sem fio");
    expect(toOgText("Hyper­X​ Cloud‍")).toBe("HyperX Cloud");
    expect(toOgText("abc‮def‬")).toBe("abcdef");
    expect(toOgText("\uD800abc\uDFFF")).toBe("abc");
  });

  it("letras de largura cheia viram as letras comuns", () => {
    expect(toOgText("ＲＴＸ ４０９０")).toBe("RTX 4090");
  });

  it("encurta só depois de 90 caracteres, sem espaço antes da reticência", () => {
    const exact = "a".repeat(MAX_OG_TEXT_LENGTH);
    expect(toOgText(exact)).toBe(exact);
    const withSpace = `${"a".repeat(MAX_OG_TEXT_LENGTH - 2)} ${"b".repeat(20)}`;
    expect(toOgText(withSpace)).toBe(`${"a".repeat(MAX_OG_TEXT_LENGTH - 2)}…`);
  });

  it("conta letras acentuadas como uma ao encurtar", () => {
    const result = toOgText("ção".repeat(60));
    expect(Array.from(result)).toHaveLength(MAX_OG_TEXT_LENGTH);
  });

  it("aplicar duas vezes dá o mesmo resultado", () => {
    for (const text of ["Placa de vídeo 🎮", "ḃ ﬁ ＲＴＸ", "Mouse\u0000 sem fio", "x".repeat(200)]) {
      expect(toOgText(toOgText(text))).toBe(toOgText(text));
    }
  });
});
