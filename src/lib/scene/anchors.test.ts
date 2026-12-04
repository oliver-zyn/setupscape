import { describe, expect, it } from "vitest";
import {
  DESK,
  getSlotGroupMarker,
  ROOM,
  SLOT_ANCHORS,
  type SlotAnchor,
  type Vec3,
} from "@/lib/scene/anchors";
import { createEmptyScene, type Scene, type SceneItem } from "@/lib/scene/schema";
import { SLOT_GROUPS, SLOT_IDS, SLOTS, type SlotGroupId } from "@/lib/scene/slots";

/** Tabela "Contrato com o site" do STYLE_KIT. */
const STYLE_KIT_SOCKETS = {
  pc: [0.45, 0.75, -0.05],
  monitor: [0, 0.75, -0.12],
  teclado: [-0.08, 0.75, 0.15],
  mouse: [0.28, 0.75, 0.15],
  cadeira: [0, 0, 0.55],
} as const satisfies Record<string, Vec3>;

const SOCKET_EXTRA: Vec3 = [-0.48, 0.75, -0.12];

/** Altura do topo do monitor de 27" sobre a mesa (~0,47 m de altura). */
const MONITOR_TOP_Y = DESK.topHeight + 0.47;

function expectPosition(actual: Vec3, expected: Vec3) {
  actual.forEach((value, axis) => {
    expect(value).toBeCloseTo(expected[axis] ?? Number.NaN, 6);
  });
}

function firstAnchor(slot: keyof typeof SLOT_ANCHORS): SlotAnchor {
  return SLOT_ANCHORS[slot][0];
}

function extraAnchor(index: number): SlotAnchor {
  const anchor = SLOT_ANCHORS.extra[index];
  if (!anchor) {
    throw new Error(`extra ${index} não tem posição`);
  }
  return anchor;
}

function sceneWith(itens: SceneItem[]): Scene {
  return { ...createEmptyScene(), itens };
}

function group(id: SlotGroupId) {
  const found = SLOT_GROUPS.find((candidate) => candidate.id === id);
  if (!found) {
    throw new Error(`grupo ${id} não existe`);
  }
  return found;
}

describe("âncoras dos slots", () => {
  it("tem uma posição para cada item que o slot aceita", () => {
    for (const slot of SLOT_IDS) {
      expect(SLOT_ANCHORS[slot]).toHaveLength(SLOTS[slot].maxItems);
    }
    expect(SLOT_ANCHORS.extra).toHaveLength(3);
  });

  it("segue a tabela de encaixes do STYLE_KIT", () => {
    for (const [slot, position] of Object.entries(STYLE_KIT_SOCKETS)) {
      expectPosition(firstAnchor(slot as keyof typeof STYLE_KIT_SOCKETS).position, position);
    }
    expectPosition(firstAnchor("extra").position, SOCKET_EXTRA);
  });

  it("gira só a cadeira, 180° em Y, para olhar a mesa", () => {
    for (const slot of SLOT_IDS) {
      for (const anchor of SLOT_ANCHORS[slot]) {
        expect(anchor.rotationY).toBe(slot === "cadeira" ? Math.PI : 0);
      }
    }
  });

  it("põe os itens da mesa sobre o tampo e a cadeira no chão", () => {
    for (const slot of ["pc", "monitor", "teclado", "mouse"] as const) {
      expect(firstAnchor(slot).surface).toBe("desk");
      expect(firstAnchor(slot).position[1]).toBe(DESK.topHeight);
    }
    expect(firstAnchor("cadeira").surface).toBe("floor");
  });

  it("põe os encaixes da mesa dentro do tampo", () => {
    for (const slot of SLOT_IDS) {
      for (const anchor of SLOT_ANCHORS[slot]) {
        if (anchor.surface !== "desk") {
          continue;
        }
        const [x, , z] = anchor.position;
        expect(Math.abs(x)).toBeLessThanOrEqual(DESK.width / 2);
        expect(Math.abs(z)).toBeLessThanOrEqual(DESK.depth / 2);
      }
    }
  });

  it("põe a cadeira à frente da mesa, fora do tampo", () => {
    const [x, , z] = firstAnchor("cadeira").position;
    expect(z).toBeGreaterThan(DESK.depth / 2);
    expect(Math.abs(x)).toBeLessThan(DESK.width / 2);
  });

  it("põe o segundo extra no chão, à esquerda da mesa e dentro do quarto", () => {
    const plant = extraAnchor(1);
    const [x, y] = plant.position;
    expect(plant.surface).toBe("floor");
    expect(y).toBe(0);
    expect(x).toBeLessThan(-DESK.width / 2);
    expect(x).toBeGreaterThan(ROOM.leftWallX);
  });

  it("encosta o pôster na parede de fundo, acima e à esquerda do monitor", () => {
    const poster = extraAnchor(2);
    const [x, y, z] = poster.position;
    expect(poster.surface).toBe("wall");
    expect(z).toBe(ROOM.backWallZ);
    expect(x).toBeLessThan(firstAnchor("monitor").position[0]);
    expect(y).toBeGreaterThan(MONITOR_TOP_Y);
    expect(y).toBeLessThan(ROOM.wallHeight);
  });

  it("apoia a borda de baixo do pôster a 1,30 m, como no STYLE_KIT", () => {
    expect(extraAnchor(2).position[1]).toBeCloseTo(1.3, 6);
  });

  it("deixa todas as posições dentro do quarto", () => {
    for (const slot of SLOT_IDS) {
      for (const { position } of SLOT_ANCHORS[slot]) {
        const [x, y, z] = position;
        expect(x).toBeGreaterThanOrEqual(ROOM.leftWallX);
        expect(x).toBeLessThanOrEqual(ROOM.leftWallX + ROOM.width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(z).toBeGreaterThanOrEqual(ROOM.backWallZ);
        expect(z).toBeLessThanOrEqual(ROOM.backWallZ + ROOM.depth);
      }
    }
  });
});

describe("quarto", () => {
  it("encosta a parede de fundo atrás da mesa com 2 cm de folga", () => {
    expect(ROOM.backWallZ).toBeCloseTo(-DESK.depth / 2 - 0.02, 6);
  });

  it("deixa a parede da esquerda além da mesa", () => {
    expect(ROOM.leftWallX).toBeLessThan(-DESK.width / 2);
  });

  it("segue as medidas do room_basic no STYLE_KIT", () => {
    expect(ROOM.backWallZ).toBeCloseTo(-0.32, 6);
    expect(ROOM.leftWallX).toBeCloseTo(-1.2, 6);
    expect(ROOM.leftWallX + ROOM.width).toBeCloseTo(2.8, 6);
    expect(ROOM.backWallZ + ROOM.depth).toBeCloseTo(3.68, 6);
    expect(ROOM.wallHeight).toBeCloseTo(2.8, 6);
  });
});

describe("getSlotGroupMarker", () => {
  it("marca os grupos de um slot na posição do slot", () => {
    const scene = createEmptyScene();
    for (const id of ["pc", "monitor", "cadeira"] as const) {
      const marker = getSlotGroupMarker(group(id), scene);
      expectPosition(marker.position, STYLE_KIT_SOCKETS[id]);
      expect(marker.surface).toBe(firstAnchor(id).surface);
    }
  });

  it("marca teclado e mouse entre os dois encaixes", () => {
    const marker = getSlotGroupMarker(group("perifericos"), createEmptyScene());
    expectPosition(marker.position, [0.1, 0.75, 0.15]);
    expect(marker.surface).toBe("desk");
  });

  it("marca a primeira posição livre dos extras", () => {
    const extra = (produto_id: string): SceneItem => ({ slot: "extra", produto_id });
    const markerWith = (count: number) =>
      getSlotGroupMarker(
        group("extras"),
        sceneWith(Array.from({ length: count }, (_, index) => extra(`extra-${index}`))),
      );

    expectPosition(markerWith(0).position, SOCKET_EXTRA);
    expect(markerWith(1)).toEqual({ position: extraAnchor(1).position, surface: "floor" });
    expect(markerWith(2)).toEqual({ position: extraAnchor(2).position, surface: "wall" });
    expect(markerWith(3)).toEqual(markerWith(2));
  });

  it("mantém teclado e mouse entre os encaixes com um ou os dois já ocupados", () => {
    const between: Vec3 = [0.1, 0.75, 0.15];
    const keyboardOnly = sceneWith([{ slot: "teclado", produto_id: "teclado-a" }]);
    const both = sceneWith([
      { slot: "teclado", produto_id: "teclado-a" },
      { slot: "mouse", produto_id: "mouse-a" },
    ]);
    expectPosition(getSlotGroupMarker(group("perifericos"), keyboardOnly).position, between);
    expectPosition(getSlotGroupMarker(group("perifericos"), both).position, between);
  });

  it("não muda o marcador por itens de outros slots", () => {
    const scene = sceneWith([{ slot: "pc", produto_id: "gabinete", config: {} }]);
    expectPosition(getSlotGroupMarker(group("extras"), scene).position, SOCKET_EXTRA);
    expectPosition(getSlotGroupMarker(group("pc"), scene).position, STYLE_KIT_SOCKETS.pc);
  });
});
