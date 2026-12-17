import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SLOT_GROUPS } from "@/lib/scene/slots";
import {
  CARD_COLOR_TOKENS,
  CARD_COLORS,
  CARD_LABEL_TRACKING_EM,
  CARD_TYPE,
  CARD_TYPEFACES,
  CARD_VIGNETTE,
  CARD_WORDMARK,
  CARD_ZONE_COLORS,
  cardColorChannels,
  cardFont,
  parseCardFont,
  rgba,
  vignetteEllipse,
  type CardColor,
} from "./card-style";
import { readFontMetrics } from "./font-metrics";

const SRC_DIR = fileURLToPath(new URL("../../", import.meta.url));
const GLOBALS = readFileSync(path.join(SRC_DIR, "app", "globals.css"), "utf8");
const FONTS_DIR = path.join(SRC_DIR, "app", "fonts");

/** As declarações de um bloco `seletor { ... }` do globals.css. */
function tokens(selector: string): Map<string, string> {
  const start = GLOBALS.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`bloco ${selector} não encontrado`);
  const open = GLOBALS.indexOf("{", start);
  const body = GLOBALS.slice(open + 1, GLOBALS.indexOf("}", open)).replace(/\/\*[\s\S]*?\*\//g, "");
  return new Map(
    [...body.matchAll(/([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [
      name ?? "",
      (value ?? "").replace(/\s+/g, " ").trim(),
    ]),
  );
}

const DARK = tokens(':root[data-theme="escuro"]');
const SHARED = tokens(":root");

function luminance(color: string): number {
  const { r, g, b } = cardColorChannels(color);
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

/** A cor `top` (com a transparência dela) sobre um fundo opaco, em `#rrggbb`. */
function over(top: string, under: string): string {
  const a = cardColorChannels(top);
  const b = cardColorChannels(under);
  const mix = (x: number, y: number) => Math.round(x * a.a + y * (1 - a.a));
  return `#${[mix(a.r, b.r), mix(a.g, b.g), mix(a.b, b.b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

describe("cores do card", () => {
  it.each(Object.keys(CARD_COLORS) as CardColor[])("%s é o token do tema escuro do site", (color) => {
    expect(CARD_COLORS[color]).toBe(DARK.get(CARD_COLOR_TOKENS[color]));
  });

  it.each(SLOT_GROUPS.map((group) => group.id))("o ponto da zona %s é a cor dela no tema escuro", (group) => {
    expect(CARD_ZONE_COLORS[group]).toBe(DARK.get(`--color-zone-${group}`));
  });

  it("o texto e os rótulos passam 4,5:1 no fundo, na superfície da cena e com a vinheta", () => {
    const vignetted = over(CARD_COLORS.vignette, CARD_COLORS.background);
    for (const surface of [CARD_COLORS.background, CARD_COLORS.raised, vignetted]) {
      expect(contrast(CARD_COLORS.text, surface), surface).toBeGreaterThanOrEqual(4.5);
      expect(contrast(CARD_COLORS.muted, surface), surface).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("os pontos das zonas passam 3:1 no fundo, como indicador", () => {
    for (const color of Object.values(CARD_ZONE_COLORS)) {
      expect(contrast(color, CARD_COLORS.background), color).toBeGreaterThanOrEqual(3);
    }
  });

  it("rgba entende hexadecimal e rgb com barra, e multiplica a transparência", () => {
    expect(rgba("#14151f")).toBe("rgba(20, 21, 31, 1)");
    expect(rgba("#14151f", 0)).toBe("rgba(20, 21, 31, 0)");
    expect(rgba("rgb(8 8 14 / 0.6)")).toBe("rgba(8, 8, 14, 0.6)");
    expect(rgba("rgb(8 8 14 / 0.6)", 0.5)).toBe("rgba(8, 8, 14, 0.3)");
    expect(() => rgba("blue")).toThrow(/não reconhecida/);
  });
});

describe("marca, rótulos e vinheta", () => {
  it("espelham os tokens do site", () => {
    expect(SHARED.get("--wordmark-skew")).toBe(`${CARD_WORDMARK.skewDeg}deg`);
    expect(SHARED.get("--label-tracking")).toBe(`${CARD_LABEL_TRACKING_EM}em`);
    expect(CARD_WORDMARK.text).toBe("setupscape");
    const vignette = SHARED.get("--stage-vignette") ?? "";
    expect(vignette).toContain(`farthest-corner at ${CARD_VIGNETTE.centerX * 100}% ${CARD_VIGNETTE.centerY * 100}%`);
    expect(vignette).toContain("var(--stage-vignette-stops)");
    expect(SHARED.get("--stage-vignette-stops")).toBe(
      `transparent ${CARD_VIGNETTE.clearUntil * 100}%, var(--color-vignette)`,
    );
  });

  it("o holofote do palco tem o centro e a elipse da vinheta, em frações do espaço livre", () => {
    const fraction = (name: string) => Number(SHARED.get(name));
    expect(fraction("--stage-vignette-center-x")).toBe(CARD_VIGNETTE.centerX);
    expect(fraction("--stage-vignette-center-y")).toBe(CARD_VIGNETTE.centerY);
    // A elipse do `farthest-corner` é proporcional aos lados: qualquer espaço livre dá as mesmas frações.
    for (const [width, height] of [
      [1000, 600],
      [916, 690],
      [390, 300],
    ] as const) {
      const { rx, ry } = vignetteEllipse(width, height);
      expect(fraction("--stage-vignette-radius-x")).toBeCloseTo(rx / width, 4);
      expect(fraction("--stage-vignette-radius-y")).toBeCloseTo(ry / height, 4);
    }
  });

  it("a elipse da vinheta passa pelo canto mais longe, com a proporção dos lados mais perto", () => {
    const { cx, cy, rx, ry } = vignetteEllipse(1000, 600);
    expect([cx, cy]).toEqual([500, 270]);
    expect(rx / ry).toBeCloseTo(500 / 270);
    expect((500 / rx) ** 2 + (330 / ry) ** 2).toBeCloseTo(1);
  });
});

describe("tipos do card", () => {
  it("a largura e o peso de cada papel seguem a direção do site", () => {
    expect(CARD_TYPE.wordmark).toMatchObject({ stretch: "expanded", weight: 900 });
    expect(CARD_TYPE.label.stretch).toBe("semi-expanded");
    expect(CARD_TYPE.name.stretch).toBe("semi-condensed");
    expect(CARD_TYPE.body.stretch).toBe("normal");
  });

  it("cardFont e parseCardFont vão e voltam", () => {
    for (const [role, face] of Object.entries(CARD_TYPE)) {
      const font = cardFont(role as keyof typeof CARD_TYPE, 34, "'archivo', 'archivo Fallback'");
      expect(parseCardFont(font)).toEqual({ face, size: 34 });
    }
    expect(parseCardFont("600 34px sans-serif")).toBeNull();
  });

  it("cada instância estática existe, com o mesmo mapa de caracteres da fonte do site", () => {
    expect(CARD_TYPEFACES.map((face) => face.ogFile)).toHaveLength(4);
    const maps = CARD_TYPEFACES.map(
      (face) => readFontMetrics(readFileSync(path.join(FONTS_DIR, face.ogFile))).codePoints,
    );
    const first = [...(maps[0] ?? [])].sort((a, b) => a - b);
    expect(first.length).toBeGreaterThan(200);
    for (const map of maps) expect([...map].sort((a, b) => a - b)).toEqual(first);
  });

  it("as instâncias têm larguras diferentes, na ordem da direção", () => {
    const width = (file: string) => {
      const metrics = readFontMetrics(readFileSync(path.join(FONTS_DIR, file)));
      return (metrics.advance(0x6e) ?? 0) / metrics.unitsPerEm;
    };
    const expanded = width(CARD_TYPE.wordmark.ogFile);
    const wide = width(CARD_TYPE.label.ogFile);
    const normal = width(CARD_TYPE.body.ogFile);
    const condensed = width(CARD_TYPE.name.ogFile);
    expect(expanded).toBeGreaterThan(wide);
    expect(wide).toBeGreaterThan(normal);
    expect(normal).toBeGreaterThan(condensed);
  });
});
