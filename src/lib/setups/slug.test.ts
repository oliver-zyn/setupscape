import { afterEach, describe, expect, it, vi } from "vitest";
import {
  NEW_SLUG_PATTERN,
  SLUG_ALPHABET,
  SLUG_LENGTH,
  SLUG_PATTERN,
  generateSlug,
  isValidSlug,
} from "./slug";

describe("generateSlug", () => {
  const slugs = Array.from({ length: 2000 }, generateSlug);

  it("tem 10 caracteres do alfabeto novo, seguros para URL e aceitos pelo isValidSlug", () => {
    for (const slug of slugs) {
      expect(slug).toHaveLength(SLUG_LENGTH);
      expect(slug).toMatch(NEW_SLUG_PATTERN);
      expect(slug).toMatch(SLUG_PATTERN);
      expect(isValidSlug(slug)).toBe(true);
      expect(encodeURIComponent(slug)).toBe(slug);
    }
  });

  it("nunca usa 0, O, I nem l, que se confundem na leitura", () => {
    expect(SLUG_ALPHABET).toHaveLength(58);
    expect(new Set(SLUG_ALPHABET).size).toBe(58);
    for (const char of "0OIl") expect(SLUG_ALPHABET, char).not.toContain(char);
    expect(slugs.join("")).not.toMatch(/[0OIl]/);
  });

  it("não repete nem segue uma sequência", () => {
    expect(new Set(slugs).size).toBe(slugs.length);
    const sorted = [...slugs].sort();
    expect(slugs).not.toEqual(sorted);
  });

  it("usa todo o alfabeto em todas as posições", () => {
    const chars = new Set(slugs.join(""));
    expect(chars.size).toBe(58);
    for (let position = 0; position < SLUG_LENGTH; position += 1) {
      const atPosition = new Set(slugs.map((slug) => slug[position]));
      expect(atPosition.size, `posição ${position}`).toBeGreaterThan(52);
    }
  });
});

describe("generateSlug sem viés", () => {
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

  it("descarta os bytes 232 a 255 e sorteia de novo se faltar", () => {
    const spy = stubRandom([
      [232, 240, 248, 255],
      [0, 57, 58, 115, 116, 173, 174, 231, 9, 33],
    ]);
    expect(generateSlug()).toBe("1z1z1z1zAa");
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("com bytes uniformes, cada caractere sai o mesmo número de vezes", () => {
    const accepted = Array.from({ length: 232 }, (_, byte) => byte);
    const stream = Array.from({ length: 5 }, () => accepted).flat();
    const batches = Array.from({ length: stream.length / SLUG_LENGTH }, (_, i) =>
      stream.slice(i * SLUG_LENGTH, (i + 1) * SLUG_LENGTH),
    );
    stubRandom(batches);

    const counts = new Map<string, number>();
    for (let i = 0; i < batches.length; i += 1) {
      for (const char of generateSlug()) counts.set(char, (counts.get(char) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual([...SLUG_ALPHABET].sort());
    for (const char of SLUG_ALPHABET) expect(counts.get(char), char).toBe(20);
  });
});

describe("isValidSlug", () => {
  it("aceita os slugs antigos, de base62 com 0, O, I e l: os links já criados continuam abrindo", () => {
    for (const old of ["0OIl0OIl0O", "aZ0bOcIdlE", "llllllllll", "0000000000"]) {
      expect(isValidSlug(old), old).toBe(true);
      expect(old).not.toMatch(NEW_SLUG_PATTERN);
    }
  });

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
