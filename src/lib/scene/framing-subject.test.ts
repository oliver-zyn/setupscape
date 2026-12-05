import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import type { Vec3 } from "./anchors";
import { assembleScene, sizeOf, type AssembledItem } from "./assembly";
import { DESK_MODEL_IDS, DESK_TOP_Y, type DeskModelId } from "./desks";
import { boxCorners, framingBoxes, framingSubject, SUBJECT_PADDING, type SubjectBox } from "./framing-subject";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";

const MANIFEST: ModelManifest = (() => {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

function product(id: string, categoria: string, modelo: string): PublicProduct {
  return {
    id,
    categoria,
    nome: id,
    marca: "Marca",
    specs: {},
    modelo_3d_id: modelo,
    params_3d: {},
  } as unknown as PublicProduct;
}

const PRODUCTS = [
  product("gabinete", "pc_case", "pc_case_mid"),
  product("m27", "monitor", "monitor_27_flat"),
  product("cadeira", "chair", "chair_gaming"),
  product("teclado", "keyboard", "keyboard_full"),
  product("planta", "plant", "plant_small"),
  product("luminaria", "lamp", "lamp_desk"),
];
const lookup = (id: string) => PRODUCTS.find((entry) => entry.id === id);

function itemsOn(desk: DeskModelId, itens: SceneItem[]): readonly AssembledItem[] {
  const empty = createEmptyScene();
  const scene: Scene = { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
  return assembleScene(scene, lookup, MANIFEST).items;
}

function expectBox(box: SubjectBox | undefined, min: Vec3, max: Vec3) {
  expect(box).toBeDefined();
  box!.min.forEach((value, index) => expect(value).toBeCloseTo(min[index]!, 9));
  box!.max.forEach((value, index) => expect(value).toBeCloseTo(max[index]!, 9));
}

const P = SUBJECT_PADDING;

describe("framingBoxes: a mesa", () => {
  it("a caixa do tampo até o chão, com a folga (a 140 e a 160 andam 5 cm para a frente)", () => {
    expectBox(framingBoxes([], "desk_120")[0], [-0.6 - P, 0, -0.3 - P], [0.6 + P, DESK_TOP_Y + P, 0.3 + P]);
    expectBox(framingBoxes([], "desk_160")[0], [-0.8 - P, 0, -0.3 - P], [0.8 + P, DESK_TOP_Y + P, 0.4 + P]);
  });

  it("na L, inclui o braço", () => {
    expectBox(framingBoxes([], "desk_l")[0], [-0.8 - P, 0, -0.3 - P], [0.8 + P, DESK_TOP_Y + P, 0.7 + P]);
  });

  it("mesa vazia: só a caixa da mesa, oito cantos", () => {
    for (const desk of DESK_MODEL_IDS) {
      expect(framingBoxes([], desk)).toHaveLength(1);
      expect(framingSubject([], desk)).toHaveLength(8);
    }
  });
});

describe("framingBoxes: as peças", () => {
  const pc: SceneItem = { slot: "pc", produto_id: "gabinete", config: {} };
  const monitor = (orientacao: "paisagem" | "retrato"): SceneItem => ({
    slot: "monitor",
    produto_id: "m27",
    orientacao,
  });

  it("entram gabinete, monitores e cadeira; periféricos e extras ficam de fora", () => {
    const items = itemsOn("desk_120", [
      pc,
      monitor("paisagem"),
      monitor("paisagem"),
      { slot: "cadeira", produto_id: "cadeira" },
      { slot: "teclado", produto_id: "teclado" },
      { slot: "extra", produto_id: "planta" },
    ]);
    expect(items.map((item) => item.slot)).toEqual(
      expect.arrayContaining(["pc", "monitor", "monitor", "cadeira", "teclado", "extra"]),
    );
    expect(framingBoxes(items, "desk_120")).toHaveLength(1 + 4);
  });

  it("a cadeira girada para a mesa ocupa a caixa do modelo em volta do encaixe", () => {
    const items = itemsOn("desk_120", [{ slot: "cadeira", produto_id: "cadeira" }]);
    const [, chair] = framingBoxes(items, "desk_120");
    const [width, height, depth] = sizeOf(items[0]!.body);
    const [x, , z] = items[0]!.position;
    expectBox(
      chair,
      [x - width / 2 - P, 0, z - depth / 2 - P],
      [x + width / 2 + P, height + P, z + depth / 2 + P],
    );
  });

  it("o monitor em retrato fica de pé: a caixa é mais alta e mais estreita que em paisagem", () => {
    const [, landscape] = framingBoxes(itemsOn("desk_120", [monitor("paisagem")]), "desk_120");
    const [, portrait] = framingBoxes(itemsOn("desk_120", [monitor("retrato")]), "desk_120");
    expect(portrait!.max[1]).toBeGreaterThan(landscape!.max[1]);
    expect(portrait!.max[0] - portrait!.min[0]).toBeLessThan(landscape!.max[0] - landscape!.min[0]);
  });

  it("espelho em X, giro em Y e posição, nessa ordem, como o grupo da cena", () => {
    const item: AssembledItem = {
      key: "pc",
      slot: "pc",
      position: [1, 0, 0],
      rotationY: Math.PI / 2,
      mirrorX: true,
      body: { kind: "box", size: [0.2, 0.4, 0.6], center: [0.1, 0.2, 0], color: "#000" },
    };
    const [, mirrored] = framingBoxes([item], "desk_120");
    expectBox(mirrored, [0.7 - P, 0, 0 - P], [1.3 + P, 0.4 + P, 0.2 + P]);
    const [, plain] = framingBoxes([{ ...item, mirrorX: false }], "desk_120");
    expectBox(plain, [0.7 - P, 0, -0.2 - P], [1.3 + P, 0.4 + P, 0 + P]);
  });
});

describe("boxCorners", () => {
  it("os oito cantos, sem repetir", () => {
    const corners = boxCorners({ min: [0, 0, 0], max: [1, 2, 3] });
    expect(corners).toHaveLength(8);
    expect(new Set(corners.map((corner) => corner.join(","))).size).toBe(8);
    expect(corners).toContainEqual([1, 2, 3]);
    expect(corners).toContainEqual([0, 0, 0]);
  });
});
