import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Orçamento de luz da rodada: além da luz principal (a única com sombra), no
 * máximo 4 luzes dinâmicas (pontuais, retangulares ou spots) na cena
 * inteira. O resto do brilho vem de `emissive_*`, bloom e decalques. Conta
 * cada luz declarada no código do site (JSX do R3F ou `new` do three.js):
 * declare uma por uma, nunca numa lista (`map`).
 */
const MAX_DYNAMIC_LIGHTS = 4;
const DYNAMIC_LIGHT = /<(?:pointLight|rectAreaLight|spotLight)\b|new (?:PointLight|RectAreaLight|SpotLight)\(/g;
const SHADOW_LIGHT = /<(?:directionalLight|pointLight|spotLight)\b[^>]*castShadow/g;
const SOURCE_ROOT = path.resolve(__dirname, "../..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

function count(pattern: RegExp): Map<string, number> {
  const counts = new Map<string, number>();
  for (const file of sourceFiles(SOURCE_ROOT)) {
    const matches = readFileSync(file, "utf8").match(pattern)?.length ?? 0;
    if (matches > 0) counts.set(path.relative(SOURCE_ROOT, file), matches);
  }
  return counts;
}

describe("orçamento de luz da cena", () => {
  it(`no máximo ${MAX_DYNAMIC_LIGHTS} luzes pontuais ou retangulares além da principal`, () => {
    const lights = count(DYNAMIC_LIGHT);
    const total = [...lights.values()].reduce((sum, value) => sum + value, 0);
    expect(total, JSON.stringify(Object.fromEntries(lights))).toBeLessThanOrEqual(MAX_DYNAMIC_LIGHTS);
    // As três de brilho (tela, RGB, luminária): o contador acha as luzes de verdade.
    expect(total).toBeGreaterThanOrEqual(3);
  });

  it("só a luz principal projeta sombra", () => {
    const shadows = count(SHADOW_LIGHT);
    expect([...shadows.values()].reduce((sum, value) => sum + value, 0)).toBe(1);
  });
});
