import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { DESK_ANCHORS } from "./anchors";
import { assembleScene } from "./assembly";
import { deskSolids, type SolidBox } from "./desk-solids";
import { DESK_LAYOUTS, DESK_MODEL_IDS, DESK_TOP_Y, drawersOnRight, mainTopRect, type DeskModelId } from "./desks";
import { itemBox } from "./framing-subject";
import { createEmptyScene } from "./schema";
import type { DrawerSide } from "./slots";

const EPS = 1e-9;

/** As pernas e o gaveteiro: o que vai do chão até embaixo do tampo. */
function standing(solids: readonly SolidBox[]): SolidBox[] {
  return solids.filter(({ min }) => min[1] === 0);
}

function cross(a: SolidBox, b: SolidBox): boolean {
  return a.min.every((value, axis) => value < b.max[axis]! - EPS && b.min[axis]! < a.max[axis]! - EPS);
}

describe("deskSolids", () => {
  it.each(DESK_MODEL_IDS)("%s: o tampo em cima, as pernas do chão até ele e dentro dele", (desk) => {
    const solids = deskSolids(desk);
    const top = mainTopRect(DESK_LAYOUTS[desk]);
    const legs = standing(solids);
    expect(legs.length).toBeGreaterThanOrEqual(3);
    for (const solid of solids) {
      expect(solid.max[1]).toBeLessThanOrEqual(DESK_TOP_Y);
      for (const axis of [0, 1, 2]) expect(solid.min[axis]!).toBeLessThan(solid.max[axis]!);
    }
    expect(Math.max(...solids.map(({ max }) => max[1]))).toBe(DESK_TOP_Y);
    // Toda perna fica sob um tampo: o principal ou o braço do L.
    const slabs = solids.filter(({ max }) => max[1] === DESK_TOP_Y);
    for (const leg of legs) {
      expect(leg.max[1]).toBeCloseTo(DESK_TOP_Y - 0.03);
      const under = slabs.some(
        ({ min, max }) =>
          leg.min[0] >= min[0] - EPS && leg.max[0] <= max[0] + EPS && leg.min[2] >= min[2] - EPS && leg.max[2] <= max[2] + EPS,
      );
      expect(under).toBe(true);
    }
    // A perna da direita onde a cena diz (o gabinete no chão não passa dela).
    const right = legs.filter(({ max }) => max[0] > top.maxX - 0.1);
    expect(right.length).toBeGreaterThanOrEqual(1);
    for (const leg of right) expect(leg.min[0]).toBeCloseTo(DESK_ANCHORS[desk].rightLegInnerX);
  });

  it("a em L tem o braço e cinco pernas; as retas, quatro; a de gaveteiro, duas e o gaveteiro", () => {
    expect(standing(deskSolids("desk_l"))).toHaveLength(5);
    expect(deskSolids("desk_l").filter(({ max }) => max[1] === DESK_TOP_Y)).toHaveLength(2);
    for (const desk of ["desk_120", "desk_140", "desk_160"] as const) expect(standing(deskSolids(desk))).toHaveLength(4);
    expect(standing(deskSolids("desk_120_drawers"))).toHaveLength(3);
  });

  it("o gaveteiro fica onde o gabinete no chão desvia dele, dos dois lados", () => {
    const pedestal = (mirrored: boolean) => {
      const found = standing(deskSolids("desk_120_drawers", mirrored)).find(({ min, max }) => max[0] - min[0] > 0.3);
      expect(found).toBeDefined();
      return found!;
    };
    // As medidas de `drawersBox` em pc-position.test.ts.
    const left = pedestal(false);
    expect(left.min[0]).toBeCloseTo(-0.555);
    expect(left.max[0]).toBeCloseTo(-0.155);
    expect(left.min[2]).toBeCloseTo(-0.27);
    expect(left.max[2]).toBeCloseTo(0.23);
    const right = pedestal(true);
    expect(right.min[0]).toBeCloseTo(0.155);
    expect(right.max[0]).toBeCloseTo(0.555);
  });

  it("espelhar troca as pernas de lado em volta da origem da mesa", () => {
    for (const desk of DESK_MODEL_IDS) {
      const originX = DESK_LAYOUTS[desk].origin[0];
      const mirrored = deskSolids(desk, true);
      for (const [index, { min, max }] of deskSolids(desk).entries()) {
        expect(mirrored[index]!.min[0]).toBeCloseTo(2 * originX - max[0]);
        expect(mirrored[index]!.max[0]).toBeCloseTo(2 * originX - min[0]);
        expect(mirrored[index]!.min[2]).toBe(min[2]);
      }
    }
  });
});

const MANIFEST: ModelManifest = (() => {
  const raw = JSON.parse(readFileSync(path.join(process.cwd(), "public", "models", "manifest.json"), "utf8")) as unknown;
  const result = parseModelManifest(raw);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

describe("o gabinete no chão e as partes da mesa", () => {
  const cases = DESK_MODEL_IDS.flatMap((desk) =>
    (["esquerda", "direita"] as const satisfies readonly DrawerSide[]).map((gaveteiro) => ({ desk, gaveteiro })),
  );

  it.each(cases)("$desk, gaveteiro à $gaveteiro: o gabinete não atravessa perna nem gaveteiro", ({ desk, gaveteiro }) => {
    const empty = createEmptyScene();
    const scene = {
      ...empty,
      mesa: { ...empty.mesa, modelo: desk as DeskModelId, gaveteiro },
      itens: [{ slot: "pc" as const, tamanho: "grande" as const, posicao: "chao" as const }],
    };
    const pc = assembleScene(scene, MANIFEST).items.find((item) => item.slot === "pc");
    expect(pc).toBeDefined();
    const box = itemBox(pc!);
    const crossed = standing(deskSolids(desk, drawersOnRight(desk, gaveteiro))).filter((solid) => cross(box, solid));
    expect(crossed).toEqual([]);
  });
});
