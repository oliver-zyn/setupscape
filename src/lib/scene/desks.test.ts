import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import {
  DESK_ANCHORS,
  ROOM,
  type Vec3,
} from "./anchors";
import {
  DESK_LAYOUTS,
  DESK_MODEL_IDS,
  DESK_TOP_Y,
  deskSocket,
  mainTopRect,
  onDesk,
  resolveDeskModel,
  type DeskModelId,
  type DeskSocket,
} from "./desks";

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
  desk_160_drawers: { width: 1.6, depth: 0.7, origin: [0, 0, 0.05] },
  desk_l: { width: 1.6, depth: 0.6, origin: [0, 0, 0] },
} as const;

describe("mesas do contrato", () => {
  it("tem as seis mesas do STYLE_KIT, com tampo e origem da tabela", () => {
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
      expect(deskSocket(desk, socket)[1]).toBe(DESK_TOP_Y);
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
    expect(model?.dimensions_m.y).toBeCloseTo(DESK_TOP_Y, 6);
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

  it("a desk_120 é a mesa das cenas da rodada 1", () => {
    const desk = DESK_LAYOUTS.desk_120;
    expect(desk.top).toEqual({ width: 1.2, depth: 0.6 });
    expect(deskSocket(desk, "keyboard")).toEqual(DESK_ANCHORS.desk_120.keyboard.position);
    expect(deskSocket(desk, "mouse")).toEqual(DESK_ANCHORS.desk_120.mouse.position);
    expect(deskSocket(desk, "deskmat")).toEqual(DESK_ANCHORS.desk_120.deskmat.position);
    expect(DESK_LAYOUTS.desk_120_drawers).toEqual(desk);
  });

  it("o desenho da mesa e os encaixes do site saem dos mesmos números (DESK_ANCHORS)", () => {
    const anchors = DESK_ANCHORS.desk_120;
    expect(DESK_ANCHORS.desk_120.pc).toBe(anchors.pc);
    expect(DESK_ANCHORS.desk_120.monitor).toBe(anchors.monitor);
    expect(DESK_ANCHORS.desk_120.keyboard).toBe(anchors.keyboard);
    expect(DESK_ANCHORS.desk_120.mouse).toBe(anchors.mouse);
    expect(DESK_ANCHORS.desk_120.deskmat).toBe(anchors.deskmat);
    expect(DESK_ANCHORS.desk_120.cadeira).toBe(anchors.cadeira);
    expect(DESK_ANCHORS.desk_120.extras).toBe(anchors.extras);
    expect(DESK_ANCHORS.desk_120.extraFront).toBe(anchors.extraFront);
    expect(DESK_ANCHORS.desk_120.pcFloor).toBe(anchors.pcFloor);
  });
});

/** Tabela de encaixes do contrato, relativos à origem da mesa. */
const SOCKETS: Readonly<Record<DeskModelId, Readonly<Record<DeskSocket, Vec3>>>> = (() => {
  const desk120: Record<DeskSocket, Vec3> = {
    monitor: [0, 0.75, -0.12],
    keyboard: [-0.08, 0.75, 0.15],
    mouse: [0.28, 0.75, 0.15],
    deskmat: [0.1, 0.75, 0.1],
    pc: [0.45, 0.75, -0.05],
    extra: [-0.48, 0.75, -0.12],
    chair: [0, 0, 0.55],
  };
  const deep = (pcX: number, extraX: number): Record<DeskSocket, Vec3> => ({
    monitor: [0, 0.75, -0.15],
    keyboard: [-0.08, 0.75, 0.18],
    mouse: [0.28, 0.75, 0.18],
    deskmat: [0.1, 0.75, 0.15],
    pc: [pcX, 0.75, -0.08],
    extra: [extraX, 0.75, -0.15],
    chair: [0, 0, 0.6],
  });
  return {
    desk_120: desk120,
    desk_120_drawers: desk120,
    desk_140: deep(0.55, -0.55),
    desk_160: deep(0.65, -0.65),
    desk_160_drawers: deep(0.65, -0.65),
    desk_l: {
      monitor: [0.1, 0.75, -0.12],
      keyboard: [0.02, 0.75, 0.15],
      mouse: [0.38, 0.75, 0.15],
      deskmat: [0.2, 0.75, 0.1],
      pc: [0.65, 0.75, -0.05],
      extra: [-0.55, 0.75, 0.35],
      chair: [0.1, 0, 0.55],
    },
  };
})();

/**
 * Posições que o site calcula: gabinete no chão, face interna das pernas da
 * direita e extra na frente (relativos), planta (absoluta).
 */
const COMPUTED: Readonly<
  Record<DeskModelId, { pcFloor: Vec3; rightLegInnerX: number; extraFront: Vec3; plant: Vec3 }>
> = {
  desk_120: { pcFloor: [0.4, 0, -0.05], rightLegInnerX: 0.525, extraFront: [-0.48, 0.75, 0.12], plant: [0.85, 0, -0.1] },
  desk_120_drawers: {
    pcFloor: [0.4, 0, -0.05],
    rightLegInnerX: 0.525,
    extraFront: [-0.48, 0.75, 0.12],
    plant: [0.85, 0, -0.1],
  },
  desk_140: { pcFloor: [0.48, 0, -0.08], rightLegInnerX: 0.625, extraFront: [-0.55, 0.75, 0.18], plant: [0.95, 0, -0.15] },
  desk_160: { pcFloor: [0.58, 0, -0.08], rightLegInnerX: 0.725, extraFront: [-0.65, 0.75, 0.18], plant: [1.05, 0, -0.15] },
  // Ao lado da mesa, 1 cm à direita do gaveteiro (face de fora em 0,77); o vão embaixo acaba no gaveteiro.
  desk_160_drawers: {
    pcFloor: [0.885, 0, -0.08],
    rightLegInnerX: 0.39,
    extraFront: [-0.65, 0.75, 0.18],
    plant: [1.05, 0, -0.15],
  },
  desk_l: { pcFloor: [0.58, 0, -0.05], rightLegInnerX: 0.725, extraFront: [-0.55, 0.75, 0.35], plant: [1.05, 0, -0.1] },
};

describe("encaixes de cada mesa", () => {
  it.each(DESK_MODEL_IDS)("%s: os sete encaixes da tabela do contrato", (id) => {
    expect(DESK_LAYOUTS[id].sockets).toEqual(SOCKETS[id]);
  });

  it.each(DESK_MODEL_IDS)("%s: gabinete no chão, perna da direita, extra na frente e planta da tabela", (id) => {
    const { pcFloor, rightLegInnerX, extraFront, extraFloor } = DESK_LAYOUTS[id];
    expect({ pcFloor, rightLegInnerX, extraFront, plant: extraFloor }).toEqual(COMPUTED[id]);
  });

  it.each(DESK_MODEL_IDS)("%s: DESK_ANCHORS põe cada encaixe na origem da mesa", (id) => {
    const desk = DESK_LAYOUTS[id];
    const anchors = DESK_ANCHORS[id];
    expect(anchors.top).toEqual(mainTopRect(desk));
    expect(anchors.topY).toBe(0.75);
    expect(anchors.monitor).toEqual({ position: deskSocket(desk, "monitor"), rotationY: 0, surface: "desk" });
    expect(anchors.pc).toEqual({ position: deskSocket(desk, "pc"), rotationY: 0, surface: "desk" });
    expect(anchors.pcFloor).toEqual({ position: onDesk(desk, COMPUTED[id].pcFloor), rotationY: 0, surface: "floor" });
    expect(anchors.rightLegInnerX).toBe(desk.origin[0] + COMPUTED[id].rightLegInnerX);
    expect(anchors.cadeira).toEqual({ position: deskSocket(desk, "chair"), rotationY: Math.PI, surface: "floor" });
    expect(anchors.extras.desk.position).toEqual(deskSocket(desk, "extra"));
    expect(anchors.extraFront.position).toEqual(onDesk(desk, COMPUTED[id].extraFront));
    // A planta fica em z = -0,10 exato no sistema do site, em todas as mesas.
    expect(anchors.extras.floor.position).toEqual([COMPUTED[id].plant[0], 0, -0.1]);
    expect(anchors.extras.wall).toBe(DESK_ANCHORS.desk_120.extras.wall);
  });

  it("na desk_140, a origem 5 cm à frente leva junto todos os encaixes", () => {
    const near = (actual: Vec3, expected: Vec3) =>
      actual.forEach((value, axis) => expect(value).toBeCloseTo(expected[axis] ?? Number.NaN, 9));
    near(DESK_ANCHORS.desk_140.monitor.position, [0, 0.75, -0.1]);
    near(DESK_ANCHORS.desk_140.cadeira.position, [0, 0, 0.65]);
    near(DESK_ANCHORS.desk_140.pcFloor.position, [0.48, 0, -0.03]);
  });

  it("só a desk_l tem braço, de x -0,80 a -0,30 e z -0,30 a 0,70, e o extra fica nele", () => {
    const { arm, origin } = DESK_LAYOUTS.desk_l;
    expect(origin).toEqual([0, 0, 0]);
    expect(arm).toEqual({ minX: -0.8, maxX: -0.3, minZ: -0.3, maxZ: 0.7 });
    const [x, , z] = DESK_ANCHORS.desk_l.extras.desk.position;
    expect(x > (arm?.minX ?? 0) && x < (arm?.maxX ?? 0) && z > (arm?.minZ ?? 0) && z < (arm?.maxZ ?? 0)).toBe(true);
    for (const id of DESK_MODEL_IDS.filter((desk) => desk !== "desk_l")) {
      expect(DESK_LAYOUTS[id].arm, id).toBeNull();
    }
  });
});

describe("mesa com dois gaveteiros (desk_160_drawers)", () => {
  const twin = DESK_LAYOUTS.desk_160_drawers;

  it("tem o tampo, a origem e os encaixes de cima da Reta 160", () => {
    const straight = DESK_LAYOUTS.desk_160;
    expect(twin.origin).toEqual(straight.origin);
    expect(twin.top).toEqual(straight.top);
    expect(twin.sockets).toEqual(straight.sockets);
    expect(twin.extraFront).toEqual(straight.extraFront);
    expect(twin.extraFloor).toEqual(straight.extraFloor);
    expect(twin.arm).toBeNull();
    const anchors = DESK_ANCHORS.desk_160_drawers;
    for (const key of ["monitor", "keyboard", "mouse", "deskmat", "pc", "cadeira", "extraFront"] as const) {
      expect(anchors[key], key).toEqual(DESK_ANCHORS.desk_160[key]);
    }
    expect(anchors.extras).toEqual(DESK_ANCHORS.desk_160.extras);
  });

  it("os gaveteiros (0,38 × 0,58) ficam a 3 cm da borda do lado e a 4 cm da de trás, como no Blender", () => {
    const { pedestals } = twin;
    expect(pedestals).toEqual({ innerX: 0.39, outerX: 0.77, minZ: -0.31, maxZ: 0.27 });
    const top = mainTopRect(twin);
    expect(top.maxX - (twin.origin[0] + (pedestals?.outerX ?? 0))).toBeCloseTo(0.03, 9);
    expect((pedestals?.outerX ?? 0) - (pedestals?.innerX ?? 0)).toBeCloseTo(0.38, 9);
    expect((pedestals?.maxZ ?? 0) - (pedestals?.minZ ?? 0)).toBeCloseTo(0.58, 9);
    expect(twin.origin[2] + (pedestals?.minZ ?? 0) - top.minZ).toBeCloseTo(0.04, 9);
    // O vão embaixo do tampo acaba no gaveteiro da direita.
    expect(twin.rightLegInnerX).toBe(pedestals?.innerX);
  });

  it("a cadeira passa entre os gaveteiros com folga (vão de x -0,35 a 0,35 em volta do socket_chair)", () => {
    const [chairX] = deskSocket(twin, "chair");
    const inner = twin.origin[0] + (twin.pedestals?.innerX ?? 0);
    expect(inner - (chairX + 0.35)).toBeGreaterThanOrEqual(0.04 - 1e-9);
    expect(chairX - 0.35 - -inner).toBeGreaterThanOrEqual(0.04 - 1e-9);
  });

  it("o gabinete no chão do contrato (pc_case_mid, 0,21 m) fica ao lado da mesa, 1 cm à direita do gaveteiro", () => {
    const anchors = DESK_ANCHORS.desk_160_drawers;
    expect(anchors.pcBesideX).toBe(0.77);
    expect(anchors.pcFloor.position[0] - 0.21 / 2 - (anchors.pcBesideX ?? 0)).toBeCloseTo(0.01, 9);
  });

  it("só ela tem os gaveteiros dos dois lados e o gabinete ao lado da mesa", () => {
    for (const id of DESK_MODEL_IDS.filter((desk) => desk !== "desk_160_drawers")) {
      expect(DESK_LAYOUTS[id].pedestals, id).toBeNull();
      expect(DESK_ANCHORS[id].pcBesideX, id).toBeNull();
    }
  });
});

describe("resolveDeskModel", () => {
  it.each(DESK_MODEL_IDS)("mantém a mesa conhecida %s", (id) => {
    expect(resolveDeskModel(id)).toBe(id);
  });

  it.each(["desk_l_160", "desk_200", "", "constructor", "__proto__"])(
    "cai na desk_120 com a mesa desconhecida %j",
    (modelo) => {
      expect(resolveDeskModel(modelo)).toBe("desk_120");
    },
  );
});
