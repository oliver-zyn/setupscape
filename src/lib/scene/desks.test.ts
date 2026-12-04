import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { DESK, ROOM, SLOT_ANCHORS } from "./anchors";
import { DESK_LAYOUTS, DESK_MODEL_IDS, deskSocket, mainTopRect } from "./desks";

function loadManifest(): ModelManifest {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.manifest;
}

const MANIFEST = loadManifest();

/** Tabela "Rodada 2: contrato das mesas" do STYLE_KIT: tampo principal e origem. */
const CONTRACT = {
  desk_120: { width: 1.2, depth: 0.6, origin: [0, 0, 0] },
  desk_120_drawers: { width: 1.2, depth: 0.6, origin: [0, 0, 0] },
  desk_140: { width: 1.4, depth: 0.7, origin: [0, 0, 0.05] },
  desk_160: { width: 1.6, depth: 0.7, origin: [0, 0, 0.05] },
  desk_l: { width: 1.6, depth: 0.6, origin: [0, 0, 0] },
} as const;

describe("mesas do contrato", () => {
  it("tem as cinco mesas do STYLE_KIT, com tampo e origem da tabela", () => {
    expect(Object.keys(DESK_LAYOUTS).sort()).toEqual([...DESK_MODEL_IDS].sort());
    for (const id of DESK_MODEL_IDS) {
      const { width, depth, origin } = CONTRACT[id];
      expect(DESK_LAYOUTS[id].top, id).toEqual({ width, depth });
      expect(DESK_LAYOUTS[id].origin, id).toEqual(origin);
    }
  });

  it.each(DESK_MODEL_IDS)("%s: tampo a 0,75 m, borda de trás em z = -0,30, a 2 cm da parede", (id) => {
    const desk = DESK_LAYOUTS[id];
    expect(mainTopRect(desk).minZ).toBeCloseTo(-0.3, 9);
    expect(mainTopRect(desk).minZ - ROOM.backWallZ).toBeCloseTo(0.02, 9);
    for (const socket of ["keyboard", "mouse", "deskmat"] as const) {
      expect(deskSocket(desk, socket)[1]).toBe(DESK.topHeight);
    }
  });

  it.each(DESK_MODEL_IDS)("%s: o GLB do manifesto tem os encaixes e a largura do tampo", (id) => {
    const model = MANIFEST.models.find((entry) => entry.id === id);
    expect(model, `${id} fora do manifesto`).toBeDefined();
    expect(model?.category).toBe("desk");
    expect(model?.sockets).toEqual(
      expect.arrayContaining(["socket_keyboard", "socket_mouse", "socket_deskmat"]),
    );
    expect(model?.dimensions_m.x).toBeCloseTo(DESK_LAYOUTS[id].top.width, 6);
    expect(model?.dimensions_m.y).toBeCloseTo(DESK.topHeight, 6);
  });

  it("na desk_l, o tampo principal deixa o braço de fora (a caixa do GLB o inclui)", () => {
    const top = mainTopRect(DESK_LAYOUTS.desk_l);
    expect(top).toEqual({ minX: -0.8, maxX: 0.8, minZ: -0.3, maxZ: 0.3 });
    const model = MANIFEST.models.find((entry) => entry.id === "desk_l");
    expect(model?.dimensions_m.z).toBeCloseTo(1, 6);
    expect(top.maxZ - top.minZ).toBeLessThan(model?.dimensions_m.z ?? 0);
  });

  it("nas outras mesas, o tampo principal é a caixa inteira do GLB", () => {
    for (const id of DESK_MODEL_IDS.filter((desk) => desk !== "desk_l")) {
      const model = MANIFEST.models.find((entry) => entry.id === id);
      expect(model?.dimensions_m.z, id).toBeCloseTo(DESK_LAYOUTS[id].top.depth, 6);
    }
  });

  it("soma a origem da mesa aos encaixes do contrato", () => {
    expect(deskSocket(DESK_LAYOUTS.desk_140, "deskmat")).toEqual([0.1, 0.75, 0.2]);
    expect(deskSocket(DESK_LAYOUTS.desk_160, "keyboard")[2]).toBeCloseTo(0.23, 9);
    expect(deskSocket(DESK_LAYOUTS.desk_l, "mouse")).toEqual([0.38, 0.75, 0.15]);
  });

  it("a desk_120 é a mesa dos encaixes do site hoje (DESK e SLOT_ANCHORS)", () => {
    const desk = DESK_LAYOUTS.desk_120;
    expect(desk.top).toEqual({ width: DESK.width, depth: DESK.depth });
    expect(deskSocket(desk, "keyboard")).toEqual(SLOT_ANCHORS.teclado[0].position);
    expect(deskSocket(desk, "mouse")).toEqual(SLOT_ANCHORS.mouse[0].position);
    expect(deskSocket(desk, "deskmat")).toEqual(SLOT_ANCHORS.tapete[0].position);
    expect(DESK_LAYOUTS.desk_120_drawers).toEqual(desk);
  });
});
