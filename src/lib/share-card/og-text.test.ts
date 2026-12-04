import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_OG_TEXT_LENGTH, toOgText } from "./og-text";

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

  it("só deixa passar caracteres que a fonte padrão do next/og tem", () => {
    const font = readFileSync(defaultOgFontPath());
    const covered = cmapCodePoints(font);
    const kept: number[] = [];
    for (let codePoint = 0x20; codePoint <= 0x2fff; codePoint += 1) {
      const char = String.fromCodePoint(codePoint);
      if (toOgText(`a${char}a`) === `a${char}a`) kept.push(codePoint);
    }
    expect(kept.length).toBeGreaterThan(300);
    expect(kept.filter((codePoint) => !covered.has(codePoint))).toEqual([]);
  });
});

/** A fonte que o `ImageResponse` usa quando não recebe outra. */
function defaultOgFontPath(): string {
  const require = createRequire(import.meta.url);
  const nextDir = path.dirname(require.resolve("next/package.json"));
  return path.join(nextDir, "dist/compiled/@vercel/og/Geist-Regular.ttf");
}

/** Code points da tabela `cmap` da fonte (subtabelas de formato 4 e 12). */
function cmapCodePoints(font: Buffer): Set<number> {
  const tableCount = font.readUInt16BE(4);
  let cmap = -1;
  for (let index = 0; index < tableCount; index += 1) {
    const record = 12 + index * 16;
    if (font.toString("ascii", record, record + 4) === "cmap") cmap = font.readUInt32BE(record + 8);
  }
  if (cmap < 0) throw new Error("fonte sem tabela cmap");
  const codePoints = new Set<number>();
  const subtables = font.readUInt16BE(cmap + 2);
  for (let index = 0; index < subtables; index += 1) {
    const table = cmap + font.readUInt32BE(cmap + 4 + index * 8 + 4);
    const format = font.readUInt16BE(table);
    if (format === 4) {
      const segments = font.readUInt16BE(table + 6) / 2;
      const ends = table + 14;
      const starts = ends + segments * 2 + 2;
      for (let segment = 0; segment < segments; segment += 1) {
        const end = font.readUInt16BE(ends + segment * 2);
        const start = font.readUInt16BE(starts + segment * 2);
        for (let codePoint = start; codePoint <= end && codePoint < 0xffff; codePoint += 1) {
          codePoints.add(codePoint);
        }
      }
    } else if (format === 12) {
      const groups = font.readUInt32BE(table + 12);
      for (let group = 0; group < groups; group += 1) {
        const start = font.readUInt32BE(table + 16 + group * 12);
        const end = font.readUInt32BE(table + 20 + group * 12);
        for (let codePoint = start; codePoint <= end; codePoint += 1) codePoints.add(codePoint);
      }
    }
  }
  return codePoints;
}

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
