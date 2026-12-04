import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataDirError, resolveDataDir } from "./data-dir";

const ROOT = path.resolve("/projetos/setupscape");

describe("resolveDataDir", () => {
  it("usa .data quando DATA_DIR não está definido ou está vazio", () => {
    expect(resolveDataDir(undefined, ROOT)).toBe(path.join(ROOT, ".data"));
    expect(resolveDataDir("  ", ROOT)).toBe(path.join(ROOT, ".data"));
  });

  it("aceita subpastas relativas ou absolutas dentro do projeto", () => {
    expect(resolveDataDir("dados/dev", ROOT)).toBe(path.join(ROOT, "dados", "dev"));
    expect(resolveDataDir(path.join(ROOT, "outra"), ROOT)).toBe(path.join(ROOT, "outra"));
    expect(resolveDataDir("./x/../y", ROOT)).toBe(path.join(ROOT, "y"));
    expect(resolveDataDir("..data", ROOT)).toBe(path.join(ROOT, "..data"));
  });

  it.each([
    ["a pasta pai", ".."],
    ["um caminho que sobe", "../fora"],
    ["um caminho que sobe no meio", "dados/../../fora"],
    ["a própria raiz", "."],
    ["um caminho absoluto fora", path.resolve("/tmp/dados")],
    ["uma pasta irmã com o mesmo começo de nome", `${ROOT}-outro`],
    ["uma pasta irmã relativa", "../setupscape-outro/dados"],
    ["a raiz absoluta do projeto", ROOT],
  ])("recusa %s", (_, value) => {
    expect(() => resolveDataDir(value, ROOT)).toThrow(DataDirError);
  });

  it.each([
    ["public", "public"],
    ["uma subpasta de public", "public/dados"],
    ["public escrito com maiúsculas", "Public/dados"],
    ["public por um caminho que dá a volta", "dados/../public"],
    ["public absoluto", path.join(ROOT, "public", "x")],
    [".next", ".next"],
    ["uma subpasta de .next", ".next/cache/dados"],
    ["src", "src"],
    ["uma subpasta de src", "src/lib/dados"],
    ["node_modules", "node_modules/.cache"],
    [".git", ".git"],
    ["uma subpasta de .git", ".git/dados"],
  ])("recusa %s", (_, value) => {
    expect(() => resolveDataDir(value, ROOT)).toThrow(DataDirError);
  });

  it("aceita pastas que só começam com o nome de uma proibida", () => {
    expect(resolveDataDir("public-dados", ROOT)).toBe(path.join(ROOT, "public-dados"));
    expect(resolveDataDir("dados/public", ROOT)).toBe(path.join(ROOT, "dados", "public"));
    expect(resolveDataDir(".nextdados", ROOT)).toBe(path.join(ROOT, ".nextdados"));
  });

  it("tira espaços em volta do valor", () => {
    expect(resolveDataDir("  dados  ", ROOT)).toBe(path.join(ROOT, "dados"));
  });

  it.runIf(process.platform === "win32")("no Windows, recusa outro disco e barra invertida que sobe", () => {
    expect(() => resolveDataDir("D:\\dados", ROOT)).toThrow(DataDirError);
    expect(() => resolveDataDir("..\\fora", ROOT)).toThrow(DataDirError);
    expect(() => resolveDataDir("dados\\..\\..\\fora", ROOT)).toThrow(DataDirError);
  });
});
