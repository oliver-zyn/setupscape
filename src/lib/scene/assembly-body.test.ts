import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/catalog/categories";
import { SCALE_MIN } from "@/lib/models/contract";
import { KEYBOARD_LAYOUTS, KEYBOARD_WIDTH_M } from "@/lib/models/keyboard-layouts";
import type { ModelEntry, ModelManifest } from "@/lib/models/manifest";
import {
  DESK_ANCHORS,
} from "./anchors";
import { assembleScene } from "./assembly";
import { type ItemBody, boxSizeOf, resolveBody, sizeOf } from "./assembly-body";
import { createEmptyScene, type Scene } from "./schema";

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

function modelOf(body: ItemBody) {
  if (body.kind !== "model") throw new Error("esperava modelo, veio caixa");
  return body;
}

describe("resolveBody: teclados por formato", () => {
  it("keyboard_60 sem GLB usa o keyboard_full estreitado, não a caixa", () => {
    const body = modelOf(resolveBody("keyboard", "keyboard_60", { cor: "#ffffff" }, ONLY_FULL));
    expect(body.model).toBe(FULL);
    expect(body.scale).toEqual([0.29 / 0.44, 1, 1]);
    expect(body.color).toBe("#ffffff");
    expect(sizeOf(body)[0]).toBeCloseTo(0.29, 10);
    expect(sizeOf(body.fallback)[0]).toBeCloseTo(0.29, 10);
  });

  it("60% e completo saem com larguras diferentes", () => {
    const sixty = resolveBody("keyboard", "keyboard_60", {}, ONLY_FULL);
    const tkl = resolveBody("keyboard", "keyboard_tkl", {}, ONLY_FULL);
    const full = resolveBody("keyboard", "keyboard_full", {}, ONLY_FULL);
    expect(sizeOf(sixty)[0]).toBeCloseTo(0.29, 10);
    expect(sizeOf(tkl)[0]).toBeCloseTo(0.36, 10);
    expect(sizeOf(full)[0]).toBeCloseTo(0.44, 10);
  });

  it("a escala da peça multiplica a do substituto", () => {
    const body = modelOf(resolveBody("keyboard", "keyboard_75", { escala: { x: 1.1 } }, ONLY_FULL));
    expect(body.scale[0]).toBeCloseTo(1.1 * (0.32 / 0.44), 10);
  });

  it("com o GLB do formato no manifesto, usa ele sem estreitar", () => {
    const own = keyboard("keyboard_60", 0.29);
    const manifest: ModelManifest = { version: 1, models: [FULL, own] };
    const body = modelOf(resolveBody("keyboard", "keyboard_60", {}, manifest));
    expect(body.model).toBe(own);
    expect(body.scale).toEqual([1, 1, 1]);
    expect(sizeOf(body.fallback)[0]).toBeCloseTo(0.29, 10);
  });

  it("sem manifesto, a caixa da categoria já sai na largura do formato", () => {
    const body = resolveBody("keyboard", "keyboard_65", {}, null);
    expect(body.kind).toBe("box");
    expect(sizeOf(body)[0]).toBeCloseTo(0.31, 10);
    expect(body.kind === "box" && body.color).toBe(CATEGORIES.keyboard.boxColor);
  });

  it("o modelo substituto precisa ser da categoria da peça", () => {
    expect(resolveBody("mouse", "keyboard_60", {}, ONLY_FULL).kind).toBe("box");
  });

  it("fora do teclado, a caixa não leva a escala do substituto", () => {
    const [mouseWidth] = boxSizeOf("mouse");
    for (const manifest of [ONLY_FULL, null]) {
      const body = resolveBody("mouse", "keyboard_60", { escala: { x: 1.1 } }, manifest);
      expect(body.kind).toBe("box");
      expect(sizeOf(body)[0]).toBeCloseTo(mouseWidth * 1.1, 10);
    }
  });
});

describe("resolveBody: caixa genérica na largura do formato", () => {
  const MOUSE_ONLY: ModelManifest = {
    version: 1,
    models: [{ ...FULL, id: "mouse_basic", category: "mouse" }],
  };
  const [, BOX_HEIGHT, BOX_DEPTH] = boxSizeOf("keyboard");

  function boxOf(body: ItemBody) {
    if (body.kind !== "box") throw new Error("esperava caixa, veio modelo");
    return body;
  }

  it.each(KEYBOARD_LAYOUTS)(
    "keyboard_%s sem o próprio GLB nem o keyboard_full vira caixa na largura do formato",
    (layout) => {
      const box = boxOf(resolveBody("keyboard", `keyboard_${layout}`, { cor: "#123456" }, MOUSE_ONLY));
      expect(box.size[0]).toBeCloseTo(KEYBOARD_WIDTH_M[layout], 10);
      expect(box.size[1]).toBe(BOX_HEIGHT);
      expect(box.size[2]).toBe(BOX_DEPTH);
      expect(box.center).toEqual([0, BOX_HEIGHT / 2, 0]);
      // A caixa fica na cor da categoria, não na cor escolhida.
      expect(box.color).toBe(CATEGORIES.keyboard.boxColor);
    },
  );

  it("manifesto vazio dá a mesma caixa que manifesto null", () => {
    const empty = resolveBody("keyboard", "keyboard_75", {}, { version: 1, models: [] });
    expect(empty).toEqual(resolveBody("keyboard", "keyboard_75", {}, null));
    expect(sizeOf(empty)[0]).toBeCloseTo(0.32, 10);
  });

  it("a escala da peça multiplica a largura do formato também na caixa", () => {
    const box = boxOf(resolveBody("keyboard", "keyboard_75", { escala: { x: 1.1, y: 2 } }, null));
    expect(box.size[0]).toBeCloseTo(0.32 * 1.1, 10);
    expect(box.size[1]).toBeCloseTo(BOX_HEIGHT * 2, 10);
  });

  it("caixa e modelo estreitado têm a mesma largura (sem salto quando o GLB carrega)", () => {
    for (const layout of KEYBOARD_LAYOUTS) {
      const model = modelOf(resolveBody("keyboard", `keyboard_${layout}`, { escala: { x: 0.9 } }, ONLY_FULL));
      const box = resolveBody("keyboard", `keyboard_${layout}`, { escala: { x: 0.9 } }, null);
      expect(sizeOf(model)[0], layout).toBeCloseTo(sizeOf(box)[0], 10);
      expect(sizeOf(model.fallback)[0], layout).toBeCloseTo(sizeOf(box)[0], 10);
    }
  });

  it("a largura da caixa respeita o limite de escala depois de multiplicar", () => {
    const box = boxOf(resolveBody("keyboard", "keyboard_60", { escala: { x: SCALE_MIN } }, null));
    expect(box.size[0]).toBeCloseTo(0.44 * SCALE_MIN, 10);
  });

  it("modelo sem substituto continua na caixa da categoria sem estreitar", () => {
    const box = boxOf(resolveBody("keyboard", "keyboard_full", {}, null));
    expect(box.size[0]).toBeCloseTo(0.44, 10);
    expect(boxOf(resolveBody("keyboard", null, {}, null)).size[0]).toBeCloseTo(0.44, 10);
  });
});

describe("assembleScene: teclado por formato na cena", () => {
  const sixtyFive = {
    id: "teclado-65",
    categoria: "keyboard" as const,
    nome: "Teclado 65%",
    marca: "Marca",
    specs: { formato: "65%", layout: "65" },
    modelo_3d_id: "keyboard_65",
    params_3d: { cor: "#eeeeee" },
  };
  const lookup = (id: string) => (id === sixtyFive.id ? sixtyFive : undefined);
  const scene: Scene = {
    ...createEmptyScene(),
    itens: [{ slot: "teclado", produto_id: sixtyFive.id, cor: "#ff0000" }],
  };

  function keyboardItem(manifest: ModelManifest | null) {
    const items = assembleScene(scene, lookup, manifest).items;
    expect(items).toHaveLength(1);
    const [item] = items;
    if (!item) throw new Error("sem teclado na cena");
    return item;
  }

  it("sai o keyboard_full estreitado no encaixe do teclado, com a cor da cena", () => {
    const item = keyboardItem(ONLY_FULL);
    expect(item.slot).toBe("teclado");
    expect(item.position).toEqual(DESK_ANCHORS.desk_120.keyboard?.position);
    const body = modelOf(item.body);
    expect(body.model).toBe(FULL);
    expect(body.color).toBe("#ff0000");
    expect(sizeOf(body)[0]).toBeCloseTo(0.31, 10);
  });

  it("sem manifesto, a caixa do teclado já tem a largura do 65%", () => {
    const { body } = keyboardItem(null);
    expect(body.kind).toBe("box");
    expect(sizeOf(body)[0]).toBeCloseTo(0.31, 10);
  });
});
