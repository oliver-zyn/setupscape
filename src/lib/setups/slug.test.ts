import { afterEach, describe, expect, it, vi } from "vitest";
import { SLUG_LENGTH, SLUG_PATTERN, generateSlug, isValidSlug } from "./slug";

describe("generateSlug", () => {
  const slugs = Array.from({ length: 2000 }, generateSlug);

  it("tem 10 caracteres base62, seguros para URL", () => {
    for (const slug of slugs) {
      expect(slug).toHaveLength(SLUG_LENGTH);
      expect(slug).toMatch(SLUG_PATTERN);
      expect(encodeURIComponent(slug)).toBe(slug);
    }
  });

  it("não repete nem segue uma sequência", () => {
    expect(new Set(slugs).size).toBe(slugs.length);
    const sorted = [...slugs].sort();
    expect(slugs).not.toEqual(sorted);
  });

  it("usa todo o alfabeto em todas as posições", () => {
    const chars = new Set(slugs.join(""));
    expect(chars.size).toBe(62);
    for (let position = 0; position < SLUG_LENGTH; position += 1) {
      const atPosition = new Set(slugs.map((slug) => slug[position]));
      expect(atPosition.size, `posição ${position}`).toBeGreaterThan(55);
    }
  });
});

describe("generateSlug sem viés", () => {
  const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

  /** Cada chamada a getRandomValues recebe o próximo lote da lista. */
  function stubRandom(batches: number[][]) {
    let call = 0;
    return vi.spyOn(crypto, "getRandomValues").mockImplementation(<T extends ArrayBufferView | null>(
      array: T,
    ): T => {
      const bytes = array as unknown as Uint8Array;
      const batch = batches[call] ?? [];
      call += 1;
      bytes.fill(255);
      bytes.set(batch.slice(0, bytes.length));
      return array;
    });
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("descarta os bytes 248 a 255 e sorteia de novo se faltar", () => {
    const spy = stubRandom([
      [248, 249, 250, 251, 252, 253, 254, 255],
      [0, 61, 62, 123, 124, 185, 186, 247, 10, 36],
    ]);
    expect(generateSlug()).toBe("0z0z0z0zAa");
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("com bytes uniformes, cada caractere sai o mesmo número de vezes", () => {
    const accepted = Array.from({ length: 248 }, (_, byte) => byte);
    const stream = Array.from({ length: 5 }, () => accepted).flat();
    const batches = Array.from({ length: stream.length / SLUG_LENGTH }, (_, i) =>
      stream.slice(i * SLUG_LENGTH, (i + 1) * SLUG_LENGTH),
    );
    stubRandom(batches);

    const counts = new Map<string, number>();
    for (let i = 0; i < batches.length; i += 1) {
      for (const char of generateSlug()) counts.set(char, (counts.get(char) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual([...ALPHABET].sort());
    for (const char of ALPHABET) expect(counts.get(char), char).toBe(20);
  });
});

describe("isValidSlug", () => {
  it("aceita só 10 caracteres base62", () => {
    expect(isValidSlug("aZ09bY18cX")).toBe(true);
    const invalid = ["", "abc", "aZ09bY18cX1", "aZ09bY18c-", "aZ09bY18c_", "../etc/pas"];
    for (const value of [...invalid, "aZ09bY18cé"]) {
      expect(isValidSlug(value), value).toBe(false);
    }
  });

  it("recusa espaço ou quebra de linha nas pontas e caracteres parecidos de outros alfabetos", () => {
    const tricky = ["aZ09bY18cX\n", "\naZ09bY18cX", " aZ09bY18c", "aZ09bY18c ", "aZ09bY18cХ", "aZ09bY18c１"];
    for (const value of tricky) {
      expect(isValidSlug(value), JSON.stringify(value)).toBe(false);
    }
  });

  it("recusa o que não é texto, mesmo que vire um slug ao ser convertido", () => {
    for (const value of [["aZ09bY18cX"], { toString: () => "aZ09bY18cX" }, 1234567890, null, undefined]) {
      expect(isValidSlug(value), String(value)).toBe(false);
    }
  });
});
