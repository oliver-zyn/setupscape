import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { KEYBOARD_LAYOUTS, KEYBOARD_WIDTH_M } from "./keyboard-layouts";
import { type ModelEntry, type ModelManifest, parseModelManifest } from "./manifest";
import { multiplyScale, resolveModel, scaleOnBase, substituteFor } from "./substitute";

function keyboard(id: string, width: number): ModelEntry {
  return {
    id,
    file: `${id}.glb`,
    category: "keyboard",
    triangles: 1084,
    size_kb: 6.6,
    dimensions_m: { x: width, y: 0.027, z: 0.13 },
    params: { color: true, scale_axes: ["x"], parts: [] },
    sockets: [],
  };
}

const FULL = keyboard("keyboard_full", 0.44);
const ONLY_FULL: ModelManifest = { version: 1, models: [FULL] };

describe("substituteFor", () => {
  it.each([
    ["keyboard_60", 0.29],
    ["keyboard_65", 0.31],
    ["keyboard_75", 0.32],
    ["keyboard_tkl", 0.36],
  ])("%s sai do keyboard_full com x = largura nominal / 0,44", (id, width) => {
    expect(substituteFor(id)).toEqual({ baseId: "keyboard_full", escala: { x: width / 0.44 } });
  });

  it("o próprio modelo-base e os outros modelos não têm substituto", () => {
    expect(substituteFor("keyboard_full")).toBeNull();
    expect(substituteFor("mouse_basic")).toBeNull();
    expect(substituteFor(null)).toBeNull();
    expect(substituteFor("")).toBeNull();
  });

  it("as larguras nominais vêm de docs/MODELOS_3D.md", () => {
    expect(KEYBOARD_WIDTH_M).toEqual({ "60": 0.29, "65": 0.31, "75": 0.32, tkl: 0.36, full: 0.44 });
  });
});

describe("multiplyScale", () => {
  it("multiplica eixo a eixo; eixo ausente vale 1", () => {
    expect(multiplyScale({ x: 2, y: 3 }, { x: 0.5, z: 4 })).toEqual({ x: 1, y: 3, z: 4 });
  });

  it("sem uma das escalas, devolve a outra", () => {
    expect(multiplyScale(undefined, { x: 0.5 })).toEqual({ x: 0.5 });
    expect(multiplyScale({ y: 2 }, undefined)).toEqual({ y: 2 });
    expect(multiplyScale(undefined, undefined)).toBeUndefined();
  });
});

describe("resolveModel", () => {
  it("sem keyboard_60 no manifesto, usa o keyboard_full com x = 0,29/0,44", () => {
    const resolved = resolveModel(ONLY_FULL, "keyboard_60", undefined);
    expect(resolved?.model).toBe(FULL);
    expect(resolved?.escala).toEqual({ x: 0.29 / 0.44 });
  });

  it("multiplica pela escala que a peça já tiver", () => {
    const resolved = resolveModel(ONLY_FULL, "keyboard_60", { x: 1.2, y: 2 });
    expect(resolved?.model).toBe(FULL);
    expect(resolved?.escala?.x).toBeCloseTo(1.2 * (0.29 / 0.44), 10);
    expect(resolved?.escala?.y).toBe(2);
  });

  it("quando o GLB do formato chega ao manifesto, ele vale sozinho, com a escala da peça", () => {
    const own = keyboard("keyboard_60", 0.29);
    const manifest: ModelManifest = { version: 1, models: [FULL, own] };
    expect(resolveModel(manifest, "keyboard_60", { x: 1.1 })).toEqual({ model: own, escala: { x: 1.1 } });
  });

  it("modelo com GLB próprio e sem substituto passa direto", () => {
    expect(resolveModel(ONLY_FULL, "keyboard_full", undefined)).toEqual({ model: FULL, escala: undefined });
  });

  it("sem o modelo nem o base, ou sem manifesto, devolve null", () => {
    expect(resolveModel({ version: 1, models: [] }, "keyboard_60", undefined)).toBeNull();
    expect(resolveModel(null, "keyboard_tkl", undefined)).toBeNull();
    expect(resolveModel(ONLY_FULL, "mouse_basic", undefined)).toBeNull();
  });

  it.each(KEYBOARD_LAYOUTS)("manifesto null: keyboard_%s devolve null, com ou sem escala", (layout) => {
    expect(resolveModel(null, `keyboard_${layout}`, undefined)).toBeNull();
    expect(resolveModel(null, `keyboard_${layout}`, { x: 1.2 })).toBeNull();
  });

  it("manifesto com outros modelos e sem o keyboard_full: todos os formatos devolvem null", () => {
    const withoutFull: ModelManifest = { version: 1, models: [{ ...FULL, id: "mouse_basic", category: "mouse" }] };
    for (const layout of KEYBOARD_LAYOUTS) {
      expect(resolveModel(withoutFull, `keyboard_${layout}`, { x: 1.1 }), layout).toBeNull();
    }
  });

  it("sem id de modelo devolve null mesmo com o keyboard_full no manifesto", () => {
    expect(resolveModel(ONLY_FULL, null, undefined)).toBeNull();
    expect(resolveModel(ONLY_FULL, undefined, { x: 2 })).toBeNull();
    expect(resolveModel(ONLY_FULL, "", undefined)).toBeNull();
  });

  it("escala da peça sem x ganha o x do formato e mantém y e z", () => {
    const resolved = resolveModel(ONLY_FULL, "keyboard_tkl", { y: 1.5, z: 0.8 });
    expect(resolved?.model).toBe(FULL);
    expect(resolved?.escala).toEqual({ x: 0.36 / 0.44, y: 1.5, z: 0.8 });
  });

  it("não altera o objeto de escala da peça", () => {
    const escala = { x: 1.2 };
    resolveModel(ONLY_FULL, "keyboard_65", escala);
    expect(escala).toEqual({ x: 1.2 });
  });
});

describe("resolveModel com o manifesto real de public/models", () => {
  const parsed = parseModelManifest(
    JSON.parse(readFileSync(path.join(process.cwd(), "public", "models", "manifest.json"), "utf8")),
  );
  const manifest = parsed.ok ? parsed.manifest : null;

  // Vale com o GLB próprio do formato ou com o keyboard_full estreitado: a
  // largura desenhada fica a menos de 1 cm da nominal de docs/MODELOS_3D.md.
  it.each(KEYBOARD_LAYOUTS)("keyboard_%s vira um teclado na largura nominal", (layout) => {
    expect(manifest).not.toBeNull();
    const resolved = resolveModel(manifest, `keyboard_${layout}`, undefined);
    expect(resolved?.model.category).toBe("keyboard");
    const width = (resolved?.model.dimensions_m.x ?? 0) * (resolved?.escala?.x ?? 1);
    expect(Math.abs(width - KEYBOARD_WIDTH_M[layout])).toBeLessThan(0.01);
  });

  it("os formatos ficam em ordem de largura: 60 < 65 < 75 < tkl < completo", () => {
    const widths = KEYBOARD_LAYOUTS.map((layout) => {
      const resolved = resolveModel(manifest, `keyboard_${layout}`, undefined);
      return (resolved?.model.dimensions_m.x ?? 0) * (resolved?.escala?.x ?? 1);
    });
    expect([...widths].sort((a, b) => a - b)).toEqual(widths);
    expect(new Set(widths).size).toBe(widths.length);
  });
});

describe("scaleOnBase", () => {
  it("aplica o substituto mesmo sem manifesto (a caixa tem as medidas do base)", () => {
    expect(scaleOnBase("keyboard_tkl", undefined)).toEqual({ x: 0.36 / 0.44 });
    expect(scaleOnBase("keyboard_full", { x: 0.9 })).toEqual({ x: 0.9 });
    expect(scaleOnBase(null, undefined)).toBeUndefined();
  });
});
