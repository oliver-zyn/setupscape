import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LIGHTING_PRESETS, wallpaperEmissive, WALLPAPER_INTENSITY } from "./lighting";
import { MONITOR_WALLPAPERS } from "./slots";
import {
  drawDefaultScreen,
  drawWallpaper,
  pineRow,
  relativeLuminance,
  screenAspectOf,
  seededRandom,
  starField,
  WALLPAPER_LABELS,
  WALLPAPER_MAX_LUMINANCE,
  wallpaperCacheKey,
  wallpaperTextureSize,
  type Paint2D,
} from "./wallpaper";

/** Um contexto 2D falso que grava cada chamada e cada cor usada (pintura e paradas de degradê). */
function recordingContext() {
  const calls: string[] = [];
  const colors: string[] = [];
  const gradient = { addColorStop: (offset: number, color: string) => {
    calls.push(`stop ${offset.toFixed(3)} ${color}`);
    colors.push(color);
  } };
  let fill: unknown = "#000000";
  const record = (name: string) => (...args: unknown[]) => {
    calls.push(`${name} ${args.map((arg) => (typeof arg === "number" ? arg.toFixed(3) : String(arg))).join(" ")}`);
  };
  const context = {
    get fillStyle() {
      return fill as string;
    },
    set fillStyle(value: unknown) {
      fill = value;
      if (typeof value === "string") {
        colors.push(value);
        calls.push(`fillStyle ${value}`);
      }
    },
    globalAlpha: 1,
    save: record("save"),
    restore: record("restore"),
    translate: record("translate"),
    rotate: record("rotate"),
    fillRect: record("fillRect"),
    beginPath: record("beginPath"),
    moveTo: record("moveTo"),
    lineTo: record("lineTo"),
    quadraticCurveTo: record("quadraticCurveTo"),
    arc: record("arc"),
    closePath: record("closePath"),
    fill: record("fill"),
    createLinearGradient: (...args: unknown[]) => {
      record("linear")(...args);
      return gradient;
    },
    createRadialGradient: (...args: unknown[]) => {
      record("radial")(...args);
      return gradient;
    },
  } as unknown as Paint2D;
  return { context, calls, colors };
}

describe("papéis de parede gerados em código", () => {
  it("cada tema tem nome legível", () => {
    expect(MONITOR_WALLPAPERS.map((theme) => WALLPAPER_LABELS[theme])).toEqual([
      "Floresta",
      "Galáxia",
      "Abstrato",
      "Escuro",
      "Jogo",
    ]);
  });

  it("o sorteio é determinístico pela semente", () => {
    const first = seededRandom(42);
    const second = seededRandom(42);
    const values = Array.from({ length: 5 }, () => first());
    expect(Array.from({ length: 5 }, () => second())).toEqual(values);
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(seededRandom(43)()).not.toBe(values[0]);
  });

  it("os pinheiros e as estrelas saem iguais com a mesma semente, e menos numa tela de pé", () => {
    expect(pineRow(seededRandom(7), 16 / 9, 0.1, 0.2, 0.4)).toEqual(pineRow(seededRandom(7), 16 / 9, 0.1, 0.2, 0.4));
    const wide = pineRow(seededRandom(7), 32 / 9, 0.1, 0.2, 0.4);
    const tall = pineRow(seededRandom(7), 9 / 16, 0.1, 0.2, 0.4);
    expect(wide.length).toBeGreaterThan(tall.length);
    expect(wide.every((pine) => pine.height >= 0.2 && pine.height <= 0.4)).toBe(true);
    const stars = starField(seededRandom(9), 16 / 9, 120);
    expect(stars).toEqual(starField(seededRandom(9), 16 / 9, 120));
    expect(stars).toHaveLength(Math.round(120 * (16 / 9)));
    expect(stars.every((star) => star.x >= 0 && star.x < 1 && star.y >= 0 && star.y < 1)).toBe(true);
  });

  it("a proporção segue a família do monitor", () => {
    expect(screenAspectOf("monitor_27_flat")).toBeCloseTo(16 / 9);
    expect(screenAspectOf("monitor_27_curved")).toBeCloseTo(16 / 9);
    expect(screenAspectOf("monitor_ultrawide_flat")).toBeCloseTo(21 / 9);
    expect(screenAspectOf("monitor_ultrawide_curved")).toBeCloseTo(21 / 9);
    expect(screenAspectOf("monitor_superwide_curved")).toBeCloseTo(32 / 9);
  });

  it("a textura fica na proporção da tela, mais larga nas telas largas, e menor na qualidade baixa", () => {
    expect(wallpaperTextureSize(16 / 9, 1024)).toEqual({ width: 1024, height: 576 });
    expect(wallpaperTextureSize(21 / 9, 1024)).toEqual({ width: 1344, height: 576 });
    expect(wallpaperTextureSize(32 / 9, 1024)).toEqual({ width: 2048, height: 576 });
    expect(wallpaperTextureSize(16 / 9, 384)).toEqual({ width: 384, height: 216 });
  });

  it("a chave do cache separa tema, proporção, orientação e resolução", () => {
    const base = { theme: "floresta", aspect: 16 / 9, portrait: false } as const;
    const keys = new Set([
      wallpaperCacheKey(base, 1024),
      wallpaperCacheKey({ ...base, theme: "galaxia" }, 1024),
      wallpaperCacheKey({ ...base, aspect: 21 / 9 }, 1024),
      wallpaperCacheKey({ ...base, portrait: true }, 1024),
      wallpaperCacheKey(base, 384),
    ]);
    expect(keys.size).toBe(5);
    expect(wallpaperCacheKey({ ...base }, 1024)).toBe(wallpaperCacheKey(base, 1024));
  });

  it.each(MONITOR_WALLPAPERS)("%s: o desenho se repete igual e respeita o limite de luminância", (theme) => {
    for (const portrait of [false, true]) {
      const first = recordingContext();
      const second = recordingContext();
      drawWallpaper(first.context, { theme, portrait }, 512, 288);
      drawWallpaper(second.context, { theme, portrait }, 512, 288);
      expect(first.calls.length).toBeGreaterThan(5);
      expect(second.calls).toEqual(first.calls);
      for (const color of first.colors) {
        expect(relativeLuminance(color), `${theme} ${color}`).toBeLessThanOrEqual(WALLPAPER_MAX_LUMINANCE);
      }
    }
  });

  it("toda constante de cor dos desenhos fica abaixo do limite de luminância", () => {
    const source = readFileSync(path.join(process.cwd(), "src", "lib", "scene", "wallpaper.ts"), "utf8");
    // A miniatura da tela padrão (no fim do arquivo) não é papel de parede: fica de fora.
    const drawings = source.slice(0, source.indexOf("const DEFAULT_SCREEN"));
    const colors = drawings.match(/#[0-9a-f]{6}(?![0-9a-f])/gi) ?? [];
    expect(colors.length).toBeGreaterThan(30);
    for (const color of colors) {
      expect(relativeLuminance(color), color).toBeLessThanOrEqual(WALLPAPER_MAX_LUMINANCE);
    }
  });

  it("em retrato o desenho é feito de pé e girado 90° dentro da textura de paisagem", () => {
    const landscape = recordingContext();
    drawWallpaper(landscape.context, { theme: "escuro", portrait: false }, 512, 288);
    expect(landscape.calls.some((call) => call.startsWith("rotate"))).toBe(false);
    expect(landscape.calls).toContain("fillRect 0.000 0.000 512.000 288.000");

    const portrait = recordingContext();
    drawWallpaper(portrait.context, { theme: "escuro", portrait: true }, 512, 288);
    expect(portrait.calls.slice(0, 3)).toEqual(["save ", "translate 512.000 0.000", `rotate ${(Math.PI / 2).toFixed(3)}`]);
    // De pé: 288 de largura por 512 de altura.
    expect(portrait.calls).toContain("fillRect 0.000 0.000 288.000 512.000");
    expect(portrait.calls.at(-1)).toBe("restore ");
  });

  it("a miniatura da tela padrão usa o degradê da noite", () => {
    const { context, colors } = recordingContext();
    drawDefaultScreen(context, 128, 72);
    expect(colors).toContain("#142052");
    expect(colors).toContain("#070b20");
  });

  it("lê a luminância de #rrggbb e rgba(), e recusa outro formato", () => {
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1);
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("rgba(255, 255, 255, 0)")).toBeCloseTo(1);
    expect(() => relativeLuminance("white")).toThrow();
  });
});

describe("luz da tela com papel de parede", () => {
  it("a emissão é branca, mais forte à noite, e acompanha a troca de dia e noite", () => {
    expect(wallpaperEmissive(LIGHTING_PRESETS.day.emissive.screen)).toEqual({
      color: "#ffffff",
      intensity: WALLPAPER_INTENSITY.day,
    });
    expect(wallpaperEmissive(LIGHTING_PRESETS.night.emissive.screen)).toEqual({
      color: "#ffffff",
      intensity: WALLPAPER_INTENSITY.night,
    });
    const halfway = wallpaperEmissive({ color: "#ffffff", intensity: (0.35 + 5) / 2 });
    expect(halfway.intensity).toBeCloseTo((WALLPAPER_INTENSITY.day + WALLPAPER_INTENSITY.night) / 2);
    expect(WALLPAPER_INTENSITY.night).toBeGreaterThan(WALLPAPER_INTENSITY.day);
  });

  it("o ponto mais claro do papel fica abaixo do limiar do bloom de dia e mal encosta nele à noite", () => {
    expect(WALLPAPER_MAX_LUMINANCE * WALLPAPER_INTENSITY.day).toBeLessThan(LIGHTING_PRESETS.day.bloom.threshold);
    expect(WALLPAPER_MAX_LUMINANCE * WALLPAPER_INTENSITY.night).toBeLessThanOrEqual(
      LIGHTING_PRESETS.night.bloom.threshold * 1.05,
    );
  });
});
