import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readFontMetrics, textWidth } from "./font-metrics";

const font = (file: string) =>
  readFontMetrics(readFileSync(new URL(`../../app/fonts/${file}`, import.meta.url)));

describe("readFontMetrics", () => {
  it("lê o em e os avanços da instância expandida (conferido com o fontTools)", () => {
    const expanded = font("archivo-expanded-900.ttf");
    expect(expanded.unitsPerEm).toBe(1000);
    expect(textWidth(expanded, "setupscape", 1)).toBeCloseTo(7.656, 3);
  });

  it("tem os caracteres do português e diz que não tem o que falta", () => {
    const body = font("archivo-500.ttf");
    for (const char of "ção ÉÊÍÓÔÕÚÜ×·–—…") expect(body.advance(char.codePointAt(0) ?? 0), char).toBeGreaterThan(0);
    expect(body.advance(0x4e00)).toBeUndefined();
    expect(body.codePoints.has(0x20)).toBe(true);
  });

  it("caractere que a fonte não tem conta como o M, e a largura cresce com o tamanho", () => {
    const body = font("archivo-500.ttf");
    expect(textWidth(body, "显", 10)).toBeCloseTo(textWidth(body, "M", 10));
    expect(textWidth(body, "Ryzen", 20)).toBeCloseTo(textWidth(body, "Ryzen", 10) * 2);
    expect(textWidth(body, "", 20)).toBe(0);
  });

  it("recusa arquivo que não é fonte", () => {
    expect(() => readFontMetrics(new Uint8Array(64))).toThrow(/tabela/);
  });
});
