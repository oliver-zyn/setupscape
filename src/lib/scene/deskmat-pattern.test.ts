import { describe, expect, it } from "vitest";
import {
  contrastRatio,
  deskmatCacheKey,
  deskmatTextureSize,
  deskmatTones,
  DEFAULT_DESKMAT_COLOR,
  normalizeDeskmatColor,
  DESKMAT_EDGE_MARGIN,
  DESKMAT_PATTERN_LABELS,
  drawDeskmatPattern,
  LIGHT_MAT_LUMINANCE,
  matMoon,
  matStars,
  type DeskmatPatternSpec,
  type PatternPaint2D,
} from "./deskmat-pattern";
import { DESKMAT_PATTERNS } from "./slots";
import { relativeLuminance, seededRandom } from "./wallpaper";

/** Um contexto 2D falso que grava cada chamada e cada cor usada. */
function recordingContext() {
  const calls: string[] = [];
  const colors: string[] = [];
  const record =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push(`${name} ${args.map((arg) => (typeof arg === "number" ? arg.toFixed(3) : String(arg))).join(" ")}`);
    };
  const style = (name: string) => {
    let value: unknown = "#000000";
    return {
      get: () => value,
      set: (next: unknown) => {
        value = next;
        if (typeof next === "string") {
          colors.push(next);
          calls.push(`${name} ${next}`);
        }
      },
    };
  };
  const fill = style("fillStyle");
  const stroke = style("strokeStyle");
  const context = {
    get fillStyle() {
      return fill.get();
    },
    set fillStyle(value: unknown) {
      fill.set(value);
    },
    get strokeStyle() {
      return stroke.get();
    },
    set strokeStyle(value: unknown) {
      stroke.set(value);
    },
    globalAlpha: 1,
    lineWidth: 1,
    lineJoin: "miter",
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
    stroke: record("stroke"),
    createLinearGradient: record("linear"),
    createRadialGradient: record("radial"),
  } as unknown as PatternPaint2D;
  return { context, calls, colors };
}

const DESK_MAT: Omit<DeskmatPatternSpec, "theme"> = { color: "#1e1f24", width: 0.9, depth: 0.4 };
const MOUSEPAD: Omit<DeskmatPatternSpec, "theme"> = { color: "#2f5fd0", width: 0.25, depth: 0.21 };
const CATALOG_COLORS = ["#1e1f24", "#8a8d93", "#2f5fd0"] as const;
const EDGE_COLORS = ["#000000", "#ffffff", "#767676", "#737373", "#ff0000", "#00ff00", "#4a4e69"] as const;

function draw(spec: DeskmatPatternSpec, resolution = 512) {
  const { width, height } = deskmatTextureSize(spec.width, spec.depth, resolution);
  const recording = recordingContext();
  drawDeskmatPattern(recording.context, spec, width, height);
  return { ...recording, width, height };
}

describe("desenho do desk mat gerado em código", () => {
  it("cada desenho tem nome legível, na ordem do painel", () => {
    expect(DESKMAT_PATTERNS.map((pattern) => DESKMAT_PATTERN_LABELS[pattern])).toEqual([
      "Liso",
      "Lua e estrelas",
      "Geométrico",
    ]);
  });

  it.each(["lua_estrelas", "geometrico"] as const)("%s sai igual duas vezes (semente fixa)", (theme) => {
    const first = draw({ theme, ...DESK_MAT });
    const second = draw({ theme, ...DESK_MAT });
    expect(first.calls.length).toBeGreaterThan(50);
    expect(second.calls).toEqual(first.calls);
  });

  it("os dois temas desenham coisas diferentes", () => {
    expect(draw({ theme: "lua_estrelas", ...DESK_MAT }).calls).not.toEqual(
      draw({ theme: "geometrico", ...DESK_MAT }).calls,
    );
  });

  it.each(["lua_estrelas", "geometrico"] as const)("%s usa só a cor do tapete e os tons dela", (theme) => {
    for (const color of CATALOG_COLORS) {
      const tones = deskmatTones(color);
      const { colors } = draw({ theme, ...DESK_MAT, color });
      expect(new Set(colors)).toEqual(
        new Set(theme === "lua_estrelas" ? [tones.base, tones.faint, tones.soft, tones.bright] : [tones.base, tones.faint, tones.soft]),
      );
    }
  });

  it("começa pela cor do tapete inteira e termina repintando a borda nela", () => {
    const { calls, width, height } = draw({ theme: "geometrico", ...DESK_MAT });
    const tones = deskmatTones(DESK_MAT.color);
    expect(calls.slice(0, 3)).toEqual([
      "save ",
      `fillStyle ${tones.base}`,
      `fillRect 0.000 0.000 ${width.toFixed(3)} ${height.toFixed(3)}`,
    ]);
    const band = DESKMAT_EDGE_MARGIN * Math.min(width / DESK_MAT.width, height / DESK_MAT.depth);
    expect(calls.slice(-6)).toEqual([
      `fillStyle ${tones.base}`,
      `fillRect 0.000 0.000 ${width.toFixed(3)} ${band.toFixed(3)}`,
      `fillRect 0.000 ${(height - band).toFixed(3)} ${width.toFixed(3)} ${band.toFixed(3)}`,
      `fillRect 0.000 0.000 ${band.toFixed(3)} ${height.toFixed(3)}`,
      `fillRect ${(width - band).toFixed(3)} 0.000 ${band.toFixed(3)} ${height.toFixed(3)}`,
      "restore ",
    ]);
  });
});

describe("proporção real do tapete", () => {
  it("a textura tem a proporção do tapete depois da escala (nada estica)", () => {
    for (const [width, depth] of [
      [0.9, 0.4],
      [0.8, 0.3],
      [1.2, 0.6],
      [0.25, 0.21],
    ] as const) {
      for (const resolution of [384, 768, 1024]) {
        const size = deskmatTextureSize(width, depth, resolution);
        expect(Math.abs(size.width / size.height - width / depth)).toBeLessThan(0.02);
      }
    }
  });

  it("o desk mat de 90 cm ganha a resolução da qualidade; o mousepad, metade; o grande, até 4/3", () => {
    expect(deskmatTextureSize(0.9, 0.4, 1024)).toEqual({ width: 1024, height: 455 });
    expect(deskmatTextureSize(0.25, 0.21, 1024).width).toBe(512);
    expect(deskmatTextureSize(1.2, 0.6, 1024).width).toBe(1365);
    expect(deskmatTextureSize(0.9, 0.4, 384).width).toBe(384);
  });

  it("a lua é redonda (um arco só) e cabe dentro da borda, no desk mat e no mousepad", () => {
    for (const mat of [DESK_MAT, MOUSEPAD]) {
      const { width, height } = deskmatTextureSize(mat.width, mat.depth, 768);
      const scale = Math.min(width / mat.width, height / mat.depth);
      const moon = matMoon(width, height, scale);
      const margin = DESKMAT_EDGE_MARGIN * scale;
      expect(moon.x - moon.radius).toBeGreaterThan(margin);
      expect(moon.x + moon.radius).toBeLessThan(width - margin);
      expect(moon.y - moon.radius).toBeGreaterThan(margin);
      expect(moon.y + moon.radius).toBeLessThan(height - margin);
      const arcs = draw({ theme: "lua_estrelas", ...mat }, 768).calls.filter((call) =>
        call.startsWith(`arc ${moon.x.toFixed(3)} ${moon.y.toFixed(3)} `),
      );
      expect(arcs).toEqual([`arc ${moon.x.toFixed(3)} ${moon.y.toFixed(3)} ${moon.radius.toFixed(3)} 0.000 ${(Math.PI * 2).toFixed(3)}`]);
    }
  });

  it("as estrelas seguem a área real: o mousepad tem menos que o desk mat, com o mesmo tamanho em metros", () => {
    const big = matStars(seededRandom(1), 0.9, 0.4, 1000);
    const small = matStars(seededRandom(1), 0.25, 0.21, 1000);
    expect(big.length).toBeGreaterThan(small.length * 4);
    expect(Math.max(...big.map((star) => star.radius))).toBeLessThanOrEqual(3.8);
    expect(Math.max(...small.map((star) => star.radius))).toBeLessThanOrEqual(3.8);
  });
});

describe("cor fora do formato", () => {
  it("cai na cor padrão do tapete, sem lançar", () => {
    expect(normalizeDeskmatColor("azul")).toBe(DEFAULT_DESKMAT_COLOR);
    expect(normalizeDeskmatColor(undefined)).toBe(DEFAULT_DESKMAT_COLOR);
    expect(normalizeDeskmatColor("#ABCDEF")).toBe("#abcdef");
    expect(deskmatTones("#12345")).toEqual(deskmatTones(DEFAULT_DESKMAT_COLOR));
  });
});

describe("tons do desenho", () => {
  it.each([...CATALOG_COLORS, ...EDGE_COLORS])("%s: contraste suave, crescente do discreto ao forte", (color) => {
    const tones = deskmatTones(color);
    const ratios = [tones.faint, tones.soft, tones.bright].map((tone) => contrastRatio(tone, color));
    expect(ratios[0]).toBeGreaterThan(1.1);
    expect(ratios[0]).toBeLessThan(ratios[1]!);
    expect(ratios[1]).toBeLessThan(ratios[2]!);
    expect(ratios[2]).toBeLessThan(4);
  });

  it("clareia no tapete escuro e escurece no claro", () => {
    for (const color of [...CATALOG_COLORS, ...EDGE_COLORS]) {
      const lighter = relativeLuminance(deskmatTones(color).bright) > relativeLuminance(color);
      expect(lighter).toBe(relativeLuminance(color) <= LIGHT_MAT_LUMINANCE);
    }
  });

  it("a chave do cache muda com o tema, a cor, a medida e a resolução", () => {
    const spec: DeskmatPatternSpec = { theme: "geometrico", ...DESK_MAT };
    const keys = new Set([
      deskmatCacheKey(spec, 768),
      deskmatCacheKey({ ...spec, theme: "lua_estrelas" }, 768),
      deskmatCacheKey({ ...spec, color: "#8a8d93" }, 768),
      deskmatCacheKey({ ...spec, width: 0.8 }, 768),
      deskmatCacheKey(spec, 384),
    ]);
    expect(keys.size).toBe(5);
    expect(deskmatCacheKey({ ...spec, color: "#1E1F24" }, 768)).toBe(deskmatCacheKey(spec, 768));
  });
});
