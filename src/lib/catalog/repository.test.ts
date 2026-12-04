import { describe, expect, it } from "vitest";
import {
  DEFAULT_SEARCH_LIMIT,
  MAX_SEARCH_LIMIT,
  MAX_SEARCH_TEXT_LENGTH,
  foldSearchText,
  normalizeSearchQuery,
  searchTokens,
} from "./repository";

describe("foldSearchText", () => {
  it("tira acentos e maiúsculas", () => {
    expect(foldSearchText("Luminária Ergonômica")).toBe("luminaria ergonomica");
  });

  it("mantém letras de outros alfabetos", () => {
    expect(foldSearchText("Ñandú 東芝")).toBe("nandu 東芝");
  });
});

describe("searchTokens", () => {
  it("tira a pontuação de cada palavra", () => {
    expect(searchTokens("Core i7-14700K be-quiet!")).toEqual(["core", "i714700k", "bequiet"]);
  });

  it("separa por espaço e descarta vazias e repetidas", () => {
    expect(searchTokens("  RTX   4070 rtx ")).toEqual(["rtx", "4070"]);
    expect(searchTokens(" - ! ")).toEqual([]);
  });

  it("ignora o texto além do limite", () => {
    const text = `${"a".repeat(MAX_SEARCH_TEXT_LENGTH)} depois`;
    expect(searchTokens(text)).toEqual(["a".repeat(MAX_SEARCH_TEXT_LENGTH)]);
  });

  it("usa no máximo 8 palavras", () => {
    expect(searchTokens("a b c d e f g h i j")).toHaveLength(8);
  });
});

describe("normalizeSearchQuery", () => {
  it("aplica os padrões", () => {
    expect(normalizeSearchQuery({ categoria: "gpu" })).toEqual({
      categoria: "gpu",
      tokens: [],
      limite: DEFAULT_SEARCH_LIMIT,
      offset: 0,
    });
  });

  it.each([
    [0, 1],
    [-5, 1],
    [7.9, 7],
    [MAX_SEARCH_LIMIT, MAX_SEARCH_LIMIT],
    [MAX_SEARCH_LIMIT + 1, MAX_SEARCH_LIMIT],
    [Number.NaN, DEFAULT_SEARCH_LIMIT],
    [Number.POSITIVE_INFINITY, DEFAULT_SEARCH_LIMIT],
  ])("limite %s vira %s", (limite, expected) => {
    expect(normalizeSearchQuery({ categoria: "gpu", limite }).limite).toBe(expected);
  });

  it.each([
    [-1, 0],
    [3.5, 3],
    [Number.NaN, 0],
  ])("offset %s vira %s", (offset, expected) => {
    expect(normalizeSearchQuery({ categoria: "gpu", offset }).offset).toBe(expected);
  });
});
