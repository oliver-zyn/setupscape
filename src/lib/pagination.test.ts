import { describe, expect, it } from "vitest";
import { clampInteger } from "./pagination";

describe("clampInteger", () => {
  it("usa o padrão quando o valor falta ou não é finito", () => {
    expect(clampInteger(undefined, 20, 1, 50)).toBe(20);
    expect(clampInteger(Number.NaN, 20, 1, 50)).toBe(20);
    expect(clampInteger(Number.POSITIVE_INFINITY, 20, 1, 50)).toBe(20);
  });

  it("trunca e prende nos limites", () => {
    expect(clampInteger(2.9, 20, 1, 50)).toBe(2);
    expect(clampInteger(0, 20, 1, 50)).toBe(1);
    expect(clampInteger(-5, 0, 0, 100)).toBe(0);
    expect(clampInteger(51, 20, 1, 50)).toBe(50);
    expect(clampInteger(50, 20, 1, 50)).toBe(50);
  });
});
