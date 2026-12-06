import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { SCALE_MAX } from "@/lib/models/contract";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import {
  DESK_ANCHORS,
  ROOM,
  type AnchorSurface,
  type Vec3,
} from "@/lib/scene/anchors";
import { assembleScene, type AssembledScene, type ProductLookup } from "@/lib/scene/assembly";
import {
  DESK_LAYOUTS,
  DESK_MODEL_IDS,
  DESK_TOP_Y,
  mainTopRect,
  type DeskModelId,
  type TopRect,
} from "@/lib/scene/desks";
import { createEmptyScene, type SceneItem } from "@/lib/scene/schema";
import { SLOT_GROUPS, type SlotGroupId } from "@/lib/scene/slots";
import {
  buildSlotMarkers,
  groupProductNames,
  isMarkerActive,
  itemBoxes,
  markerAccessibleName,
  nextHighlight,
  type MarkerHighlight,
  type MarkerLayout,
  type SlotMarkerModel,
} from "./markers";

/** Topo do `monitor_27_flat` (0,466 m) sobre a mesa. */
const MONITOR_27_TOP = DESK_TOP_Y + 0.466;

function loadRealManifest(): ModelManifest {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.manifest;
}

const REAL_MANIFEST = loadRealManifest();

function product(
  id: string,
  categoria: CategoryId,
  modelo_3d_id: string | null,
  params_3d: PublicProduct["params_3d"] = {},
): PublicProduct {
  return { id, categoria, nome: id, marca: "Marca", specs: {}, modelo_3d_id, params_3d };
}

const PRODUCTS = [
  product("gabinete", "pc_case", "pc_case_mid"),
  product("gabinete-alto", "pc_case", "pc_case_mid", { escala: { x: 1, y: 1.3, z: 1 } }),
  product("gabinete-caixa", "pc_case", null),
  product("teclado", "keyboard", "keyboard_full"),
  product("mouse", "mouse", "mouse_basic"),
  product("cadeira", "chair", "chair_gaming"),
  product("cadeira-caixa", "chair", null),
  product("luminaria", "lamp", "lamp_desk"),
  product("headset", "headset", "headset_basic"),
  product("planta", "plant", "plant_small"),
  product("poster", "poster", "poster_frame"),
  product("monitor-27", "monitor", "monitor_27_flat"),
  product("monitor-32", "monitor", "monitor_27_flat", { escala: { x: 1.19, y: 1.19 } }),
  product("monitor-34", "monitor", "monitor_27_flat", { escala: { x: 1.33, y: 1.01 } }),
  product("monitor-caixa", "monitor", null, { escala: { x: 1.19, y: 1.19 } }),
  product("monitor-maximo", "monitor", "monitor_27_flat", { escala: { x: 1, y: SCALE_MAX } }),
  product("monitor-pequeno", "monitor", "monitor_27_flat", { escala: { x: 0.8, y: 0.5 } }),
];
const BY_ID = new Map(PRODUCTS.map((item) => [item.id, item]));
const lookupAll: ProductLookup = (id) => BY_ID.get(id);

/** Cena montada pelas peças, como a cena de edição faz. */
function layoutOf(itens: SceneItem[], lookup: ProductLookup = lookupAll): AssembledScene {
  return assembleScene({ ...createEmptyScene(), itens }, lookup, REAL_MANIFEST);
}

const EMPTY = layoutOf([]);

/**
 * A cena montada como se não sobrasse encaixe de extra (12 extras, ou tudo
 * cheio): a montagem põe o marcador no 1º pôster e marca os extras como
 * preenchidos. Com só 3 extras ainda sobra lugar na mesa (T86).
 */
function withoutFreeExtra(layout: AssembledScene): AssembledScene {
  return { ...layout, extrasFull: true, slotAnchors: { ...layout.slotAnchors, extra: DESK_ANCHORS.desk_120.extras.wall } };
}

function markerOf(groupId: SlotGroupId, layout: MarkerLayout = EMPTY): SlotMarkerModel {
  const marker = buildSlotMarkers(layout).find((candidate) => candidate.groupId === groupId);
  if (!marker) {
    throw new Error(`sem marcador para ${groupId}`);
  }
  return marker;
}

const extras = (...ids: string[]): SceneItem[] =>
  ids.map((produto_id) => ({ slot: "extra", produto_id }));
/** Um monitor em paisagem, ou dois iguais lado a lado. */
const monitor = (produto_id: string, quantidade: 1 | 2 = 1): SceneItem[] =>
  Array.from({ length: quantidade }, () => ({ slot: "monitor", produto_id, orientacao: "paisagem" }));
const pc: SceneItem = { slot: "pc", produto_id: "gabinete", config: {} };

/** Cenas que passam o marcador dos extras por mesa, chão e parede e mudam o PC de lugar. */
const LAYOUTS: readonly MarkerLayout[] = [
  EMPTY,
  layoutOf([...extras("luminaria"), ...monitor("monitor-27")]),
  layoutOf([...extras("luminaria", "planta"), ...monitor("monitor-32"), pc]),
  layoutOf([...extras("luminaria", "planta", "poster"), ...monitor("monitor-maximo")]),
  layoutOf([...monitor("monitor-27", 2), pc]),
];

describe("buildSlotMarkers", () => {
  it("cria um marcador por grupo, na ordem do painel", () => {
    const markers = buildSlotMarkers(EMPTY);
    expect(markers.map((marker) => marker.groupId)).toEqual(
      SLOT_GROUPS.map((group) => group.id),
    );
  });

  it("numa cena vazia, dá a cada marcador um rótulo curto de adicionar", () => {
    for (const marker of buildSlotMarkers(EMPTY)) {
      expect(marker.label).toMatch(/^Adicionar \S/);
      expect(marker.label.length).toBeLessThanOrEqual(30);
      expect(marker.filled).toBe(false);
    }
  });

  it("dá um rótulo diferente a cada grupo, vazio ou preenchido", () => {
    const full = layoutOf([
      pc,
      ...monitor("monitor-27"),
      { slot: "teclado", produto_id: "teclado" },
      { slot: "cadeira", produto_id: "cadeira" },
      ...extras("luminaria", "planta", "poster"),
    ]);
    for (const layout of [EMPTY, full]) {
      const markers = buildSlotMarkers(layout);
      expect(new Set(markers.map((marker) => marker.label)).size).toBe(markers.length);
    }
  });

  it("deixa o ponto preferido do rótulo abaixo do teto, mesmo com o marcador na parede", () => {
    for (const layout of LAYOUTS) {
      for (const marker of buildSlotMarkers(layout)) {
        expect(marker.labelPosition[1]).toBeLessThan(ROOM.wallHeight);
      }
    }
  });

  it("põe o ponto preferido do rótulo acima do encaixe, na mesma vertical", () => {
    for (const layout of LAYOUTS) {
      for (const marker of buildSlotMarkers(layout)) {
        const [x, y, z] = marker.placement.position;
        const [labelX, labelY, labelZ] = marker.labelPosition;
        expect([labelX, labelZ]).toEqual([x, z]);
        expect(labelY).toBeGreaterThan(y);
      }
    }
  });

  it("deixa o rótulo do monitor acima do topo do monitor de 27\" sem monitor", () => {
    const { labelPosition } = markerOf("monitor");
    expect(labelPosition[1]).toBeGreaterThan(MONITOR_27_TOP);
  });

  it("sobe o rótulo do monitor acima de um monitor maior", () => {
    const layout = layoutOf([...monitor("monitor-32")]);
    const top = layout.monitorTop ?? Number.POSITIVE_INFINITY;
    const { labelPosition } = markerOf("monitor", layout);
    expect(labelPosition[1]).toBeGreaterThan(top);
    expect(labelPosition[1]).toBeLessThan(top + 0.1);
    expect(labelPosition[1]).toBeGreaterThan(markerOf("monitor").labelPosition[1]);
  });

  it("não baixa o rótulo do monitor com um monitor pequeno", () => {
    const low = markerOf("monitor", layoutOf([...monitor("monitor-pequeno")]));
    expect(low.filled).toBe(true);
    expect(low.labelPosition).toEqual(markerOf("monitor").labelPosition);
  });

  it("não mexe nos outros rótulos por causa do monitor", () => {
    const withMonitor = buildSlotMarkers(layoutOf([...monitor("monitor-27")]));
    buildSlotMarkers(EMPTY).forEach((marker, index) => {
      if (marker.groupId !== "monitor") {
        expect(withMonitor[index]).toEqual(marker);
      }
    });
  });
});

describe("buildSlotMarkers: rótulo do grupo preenchido", () => {
  it.each([
    ["pc", [pc], "PC"],
    ["monitor", monitor("monitor-27", 2), "Monitor"],
    ["perifericos", [{ slot: "teclado", produto_id: "teclado" }], "Teclado e mouse"],
    ["perifericos", [{ slot: "mouse", produto_id: "mouse" }], "Teclado e mouse"],
    ["cadeira", [{ slot: "cadeira", produto_id: "cadeira" }], "Cadeira"],
  ] as const)("%s: mostra o nome do grupo", (groupId, itens, label) => {
    const marker = markerOf(groupId, layoutOf([...itens]));
    expect(marker).toMatchObject({ label, groupLabel: label, filled: true });
  });

  it("preencher um grupo não muda o rótulo dos outros", () => {
    const markers = buildSlotMarkers(layoutOf([{ slot: "cadeira", produto_id: "cadeira" }]));
    expect(markers.filter((marker) => marker.filled).map((marker) => marker.groupId)).toEqual(["cadeira"]);
  });

  it("extras: convida a adicionar enquanto houver superfície livre", () => {
    for (const ids of [["luminaria"], ["planta"], ["luminaria", "poster"], ["planta", "poster"]]) {
      const marker = markerOf("extras", layoutOf(extras(...ids)));
      expect(marker, ids.join(" + ")).toMatchObject({
        label: "Adicionar extra",
        filled: false,
      });
    }
  });

  it("extras: com as três superfícies ocupadas ainda sobra lugar; sem encaixe livre, mostra \"Extras\"", () => {
    const layout = layoutOf(extras("headset", "planta", "poster"));
    expect(markerOf("extras", layout)).toMatchObject({ label: "Adicionar extra", filled: false });
    expect(markerOf("extras", withoutFreeExtra(layout))).toMatchObject({ label: "Extras", filled: true });
  });

  it("peça que ainda não carregou não conta como preenchida", () => {
    const markers = buildSlotMarkers(
      layoutOf([pc, ...monitor("monitor-27"), ...extras("luminaria", "planta", "poster")], () => undefined),
    );
    expect(markers).toEqual(buildSlotMarkers(EMPTY));
  });

  it("o nome acessível sempre começa pelo texto visível", () => {
    const itens: SceneItem[] = [
      pc,
      ...monitor("monitor-27"),
      { slot: "mouse", produto_id: "mouse" },
      { slot: "cadeira", produto_id: "cadeira" },
      ...extras("luminaria", "planta", "poster"),
    ];
    const scenes = [[], itens, itens.slice(0, 3), [...extras("luminaria")]];
    for (const sceneItens of scenes) {
      const scene = { ...createEmptyScene(), itens: sceneItens };
      for (const marker of buildSlotMarkers(layoutOf(sceneItens))) {
        const names = groupProductNames(marker.groupId, scene, lookupAll);
        expect(markerAccessibleName(marker, names).startsWith(marker.label)).toBe(true);
      }
    }
  });
});

function extrasPlacement(...ids: string[]) {
  return markerOf("extras", layoutOf(extras(...ids))).placement;
}

describe("buildSlotMarkers segue a cena montada (manifesto real)", () => {
  it("leva o marcador de extras à próxima superfície livre conforme os extras desenhados", () => {
    const surfaceOf = (...ids: string[]): AnchorSurface => extrasPlacement(...ids).surface;
    expect(surfaceOf()).toBe("desk");
    expect(surfaceOf("luminaria")).toBe("floor");
    expect(surfaceOf("headset")).toBe("floor");
    expect(surfaceOf("planta")).toBe("desk");
    expect(surfaceOf("poster")).toBe("desk");
    expect(surfaceOf("poster", "luminaria")).toBe("floor");
    expect(surfaceOf("planta", "luminaria")).toBe("wall");
    expect(surfaceOf("poster", "planta")).toBe("desk");
    // Com mesa, chão e parede usados, o próximo encaixe livre: ao lado da luminária, na mesa.
    expect(surfaceOf("luminaria", "planta", "poster")).toBe("desk");
  });

  it("aponta os encaixes fixos do chão e da parede", () => {
    expect(extrasPlacement("luminaria")).toEqual({ position: DESK_ANCHORS.desk_120.extras.floor.position, surface: "floor" });
    expect(extrasPlacement("luminaria", "planta")).toEqual({
      position: DESK_ANCHORS.desk_120.extras.wall.position,
      surface: "wall",
    });
  });

  it("aponta o encaixe que o extra da mesa vai usar: socket_extra ou a frente à esquerda", () => {
    const deskMarker = (...itens: SceneItem[]) => markerOf("extras", layoutOf(itens)).placement;
    expect(deskMarker()).toEqual({ position: DESK_ANCHORS.desk_120.extras.desk.position, surface: "desk" });
    expect(deskMarker(...monitor("monitor-27"))).toEqual({ position: DESK_ANCHORS.desk_120.extras.desk.position, surface: "desk" });
    expect(deskMarker(...monitor("monitor-32"))).toEqual({ position: DESK_ANCHORS.desk_120.extras.desk.position, surface: "desk" });
    for (const wide of [monitor("monitor-34"), monitor("monitor-27", 2)]) {
      expect(deskMarker(...wide, ...extras("planta"))).toEqual({
        position: DESK_ANCHORS.desk_120.extraFront.position,
        surface: "desk",
      });
    }
  });

  it("aponta o marcador dos extras para onde a luminária acaba de ir", () => {
    for (const wide of [monitor("monitor-27"), monitor("monitor-34"), monitor("monitor-27", 2)]) {
      const before = markerOf("extras", layoutOf(wide)).placement.position;
      const after = assembleScene(
        { ...createEmptyScene(), itens: [...wide, ...extras("luminaria")] },
        lookupAll,
        REAL_MANIFEST,
      );
      const lamp = after.items.find((item) => item.key === "extra-luminaria");
      expect(lamp?.position).toEqual(before);
    }
  });

  it("aponta o PC onde o gabinete está: na mesa ou no chão, embaixo dela", () => {
    expect(markerOf("pc", layoutOf([pc, ...monitor("monitor-27")])).placement).toEqual({
      position: DESK_ANCHORS.desk_120.pc.position,
      surface: "desk",
    });
    for (const wide of [monitor("monitor-32"), monitor("monitor-34"), monitor("monitor-27", 2)]) {
      const layout = layoutOf([pc, ...wide]);
      const drawn = layout.items.find((item) => item.key === "pc");
      expect(markerOf("pc", layout).placement).toEqual({ position: DESK_ANCHORS.desk_120.pcFloor.position, surface: "floor" });
      expect(drawn?.position).toEqual(DESK_ANCHORS.desk_120.pcFloor.position);
    }
  });

  it("sem PC escolhido, aponta onde o gabinete entraria", () => {
    expect(markerOf("pc", layoutOf([...monitor("monitor-27")])).placement.surface).toBe("desk");
    expect(markerOf("pc", layoutOf([...monitor("monitor-27", 2)])).placement).toEqual({
      position: DESK_ANCHORS.desk_120.pcFloor.position,
      surface: "floor",
    });
  });

  it("deixa o rótulo do PC no chão abaixo do tampo da mesa", () => {
    const marker = markerOf("pc", layoutOf([pc, ...monitor("monitor-27", 2)]));
    expect(marker.labelPosition[1]).toBeLessThan(DESK_TOP_Y);
  });

  it("não conta como ocupada a superfície de um extra que não carregou", () => {
    const layout = layoutOf(extras("luminaria"), () => undefined);
    expect(layout.usedExtraSurfaces.size).toBe(0);
    expect(markerOf("extras", layout).placement.surface).toBe("desk");
  });

  it.each(["monitor-27", "monitor-32", "monitor-34", "monitor-caixa"])(
    "deixa o rótulo do monitor acima do topo desenhado (%s, um e dois)",
    (produto_id) => {
      for (const quantidade of [1, 2] as const) {
        const layout = layoutOf([...monitor(produto_id, quantidade)]);
        const top = layout.monitorTop;
        if (top === null) {
          throw new Error(`monitor ${produto_id} não foi desenhado`);
        }
        const label = markerOf("monitor", layout);
        expect(label.labelPosition[1]).toBeGreaterThan(top);
        expect(label.labelPosition[1]).toBeLessThan(top + 0.1);
      }
    },
  );

  it("com a maior escala do contrato, o rótulo do monitor sobe e ainda fica abaixo do teto", () => {
    const layout = layoutOf([...monitor("monitor-maximo")]);
    const label = markerOf("monitor", layout);
    expect(label.labelPosition[1]).toBeGreaterThan(layout.monitorTop ?? Number.POSITIVE_INFINITY);
    expect(label.labelPosition[1]).toBeLessThan(ROOM.wallHeight);
  });

  it("com o gabinete na mesa, sobe o rótulo do PC acima do topo dele, para não cobrir o vidro", () => {
    const empty = markerOf("pc");
    const layout = layoutOf([pc, ...monitor("monitor-27")]);
    const marker = markerOf("pc", layout);
    expect(layout.pcTop).toBeCloseTo(DESK_TOP_Y + 0.45, 6);
    expect(marker.placement.surface).toBe("desk");
    expect(marker.labelPosition[1]).toBeGreaterThan(layout.pcTop ?? Number.POSITIVE_INFINITY);
    expect(marker.labelPosition[1]).toBeLessThan((layout.pcTop ?? 0) + 0.1);
    expect(marker.labelPosition[1]).toBeGreaterThan(empty.labelPosition[1]);
  });

  it("com o gabinete no chão, deixa o rótulo do PC acima do topo dele e abaixo do tampo", () => {
    const layout = layoutOf([pc, ...monitor("monitor-27", 2)]);
    const marker = markerOf("pc", layout);
    expect(marker.placement.surface).toBe("floor");
    expect(layout.pcTop).toBeCloseTo(0.45, 6);
    expect(marker.labelPosition[1]).toBeGreaterThan(0.45);
    expect(marker.labelPosition[1]).toBeLessThan(0.55);
    expect(marker.labelPosition[1]).toBeLessThan(DESK_TOP_Y);
  });

  it("usa a altura desenhada do gabinete: escalado ou em caixa", () => {
    const tall = layoutOf([{ slot: "pc", produto_id: "gabinete-alto", config: {} }]);
    expect(tall.pcTop).toBeCloseTo(DESK_TOP_Y + 0.45 * 1.3, 6);
    expect(markerOf("pc", tall).labelPosition[1]).toBeGreaterThan(tall.pcTop ?? Number.POSITIVE_INFINITY);
    const boxed = layoutOf([{ slot: "pc", produto_id: "gabinete-caixa", config: {} }]);
    expect(boxed.pcTop).toBeCloseTo(DESK_TOP_Y + 0.45, 6);
    expect(markerOf("pc", boxed).labelPosition[1]).toBeGreaterThan(boxed.pcTop ?? Number.POSITIVE_INFINITY);
  });

  it("não mexe nos outros rótulos por causa do gabinete", () => {
    const withPc = buildSlotMarkers(layoutOf([pc]));
    buildSlotMarkers(EMPTY).forEach((marker, index) => {
      if (marker.groupId !== "pc") {
        expect(withPc[index]).toEqual(marker);
      }
    });
  });

  it("usa a altura padrão do rótulo do PC enquanto o gabinete não carregou", () => {
    const layout = layoutOf([pc], () => undefined);
    expect(layout.pcTop).toBeNull();
    expect(markerOf("pc", layout)).toEqual(markerOf("pc"));
  });

  it("usa a altura padrão do rótulo enquanto o monitor não carregou", () => {
    const layout = layoutOf([...monitor("monitor-34")], () => undefined);
    expect(buildSlotMarkers(layout)).toEqual(buildSlotMarkers(EMPTY));
  });
});

describe("isMarkerActive", () => {
  const none: MarkerHighlight = { selected: null, hovered: null, focused: null };

  it("deixa tudo apagado sem seleção, ponteiro ou foco", () => {
    for (const group of SLOT_GROUPS) {
      expect(isMarkerActive(group.id, none)).toBe(false);
    }
  });

  it("acende o grupo escolhido, o que está sob o ponteiro e o com foco", () => {
    const highlight: MarkerHighlight = {
      selected: "pc",
      hovered: "monitor",
      focused: "cadeira",
    };
    const active = SLOT_GROUPS.filter((group) => isMarkerActive(group.id, highlight));
    expect(active.map((group) => group.id)).toEqual(["pc", "monitor", "cadeira"]);
  });
});

describe("nextHighlight", () => {
  it("passa o destaque ao grupo que entra", () => {
    expect(nextHighlight(null, "pc", true)).toBe("pc");
    expect(nextHighlight("monitor", "pc", true)).toBe("pc");
  });

  it("limpa o destaque quando o mesmo grupo sai", () => {
    expect(nextHighlight("pc", "pc", false)).toBeNull();
  });

  it("não apaga o destaque de outro grupo quando um grupo sai", () => {
    expect(nextHighlight("monitor", "pc", false)).toBe("monitor");
    expect(nextHighlight(null, "pc", false)).toBeNull();
  });
});

describe("buildSlotMarkers: peças que o marcador não pode cobrir", () => {
  const full = withoutFreeExtra(
    layoutOf([
      pc,
      ...monitor("monitor-27", 2),
      { slot: "teclado", produto_id: "teclado" },
      { slot: "mouse", produto_id: "mouse" },
      { slot: "cadeira", produto_id: "cadeira" },
      ...extras("luminaria", "planta", "poster"),
    ]),
  );

  it("grupo vazio não aponta peça nenhuma", () => {
    for (const marker of buildSlotMarkers(EMPTY)) {
      expect(marker.ownBoxes).toEqual([]);
      expect(marker.itemBoxes).toEqual([]);
    }
  });

  it("grupo preenchido aponta as próprias peças, e o ponto preferido fica acima delas", () => {
    for (const marker of buildSlotMarkers(full)) {
      expect(marker.ownBoxes.length, marker.groupId).toBeGreaterThan(0);
      const top = Math.max(...marker.ownBoxes.map((box) => box.max[1]));
      expect(marker.labelPosition[1], marker.groupId).toBeGreaterThan(top);
    }
  });

  it("monitores e periféricos: uma caixa por peça desenhada", () => {
    expect(markerOf("monitor", full).ownBoxes).toHaveLength(2);
    expect(markerOf("perifericos", full).ownBoxes).toHaveLength(2);
  });

  it("extras cheios: aponta só o da parede, e os outros dois ficam como obstáculo", () => {
    const marker = markerOf("extras", full);
    expect(marker.placement.surface).toBe("wall");
    expect(marker.ownBoxes).toHaveLength(1);
    expect(marker.ownBoxes[0]?.min[1]).toBeCloseTo(1.3, 6);
    expect(marker.itemBoxes).toHaveLength(3);
  });

  it("extras pela metade: convida a adicionar e não aponta peça", () => {
    const marker = markerOf("extras", layoutOf(extras("luminaria", "planta")));
    expect(marker.ownBoxes).toEqual([]);
    expect(marker.itemBoxes).toHaveLength(2);
  });

  it("a cadeira sobe o ponto preferido acima do encosto", () => {
    const marker = markerOf("cadeira", full);
    expect(marker.labelPosition[1]).toBeGreaterThan(1.2);
    expect(marker.labelPosition[1]).toBeLessThan(ROOM.wallHeight);
  });
});

describe("itemBoxes", () => {
  const boxes = (key: string, layout: MarkerLayout) => {
    const item = layout.items.find((candidate) => candidate.key === key);
    if (!item) {
      throw new Error(`sem ${key}`);
    }
    return itemBoxes(item);
  };

  it("parte do centro da base, com as medidas escaladas", () => {
    const [box, ...rest] = boxes("pc", layoutOf([{ slot: "pc", produto_id: "gabinete-alto", config: {} }]));
    expect(rest).toEqual([]);
    const [x, y, z] = DESK_ANCHORS.desk_120.pc.position;
    expect(box?.min[1]).toBeCloseTo(y, 6);
    expect(box?.max[1]).toBeCloseTo(y + 0.45 * 1.3, 6);
    expect(((box?.min[0] ?? 0) + (box?.max[0] ?? 0)) / 2).toBeCloseTo(x, 6);
    expect(((box?.min[2] ?? 0) + (box?.max[2] ?? 0)) / 2).toBeCloseTo(z, 6);
  });

  it("cadeira: assento embaixo e, acima dele, só o encosto, virado para a frente do quarto", () => {
    const layout = layoutOf([{ slot: "cadeira", produto_id: "cadeira" }]);
    const [seat, backrest, ...rest] = boxes("cadeira", layout);
    expect(rest).toEqual([]);
    if (!seat || !backrest) {
      throw new Error("a cadeira precisa de duas caixas");
    }
    const [, , z] = DESK_ANCHORS.desk_120.cadeira.position;
    expect(seat.min[1]).toBeCloseTo(0, 6);
    expect(backrest.min[1]).toBeCloseTo(seat.max[1], 6);
    expect(backrest.max[1]).toBeGreaterThan(1.2);
    // A cadeira olha a mesa (-Z): o encosto fica do lado da câmera (+Z), mais raso que o assento.
    expect(backrest.max[2]).toBeCloseTo(seat.max[2], 6);
    expect(backrest.max[2] - backrest.min[2]).toBeLessThan((seat.max[2] - seat.min[2]) / 2);
    // A caixa fica 7 cm para trás da origem (o eixo do pistão), como diz o STYLE_KIT.
    expect((seat.min[2] + seat.max[2]) / 2).toBeCloseTo(z + 0.07, 2);
    expect(backrest.min[0]).toBeCloseTo(seat.min[0], 6);
  });

  it("cadeira sem modelo (a caixa da categoria) continua uma caixa só", () => {
    const layout = layoutOf([{ slot: "cadeira", produto_id: "cadeira-caixa" }]);
    expect(boxes("cadeira", layout)).toHaveLength(1);
  });

  it("o pôster fica rente à parede de fundo", () => {
    const [box] = boxes("extra-poster", layoutOf(extras("poster")));
    expect(box?.min[2]).toBeCloseTo(ROOM.backWallZ, 6);
    expect(box?.min[1]).toBeCloseTo(1.3, 6);
    expect(box?.max[2]).toBeGreaterThan(ROOM.backWallZ);
  });
});

describe("nome acessível do marcador", () => {
  const named = new Map<string, PublicProduct>([
    ["lg", { ...product("lg", "monitor", "monitor_27_flat"), marca: "LG", nome: "UltraGear 27GR75Q" }],
    ["logi", { ...product("logi", "mouse", "mouse_basic"), marca: "Logitech", nome: "Logitech G305" }],
    ["teclado", { ...product("teclado", "keyboard", "keyboard_full"), marca: "Keychron", nome: "K2" }],
    ["luz", { ...product("luz", "lamp", "lamp_desk"), marca: "", nome: "Luminária de mesa" }],
    ["vaso", { ...product("vaso", "plant", "plant_small"), marca: "Genérica", nome: "Planta média" }],
  ]);
  const lookupNamed: ProductLookup = (id) => named.get(id);
  const sceneOf = (...itens: SceneItem[]) => ({ ...createEmptyScene(), itens });

  it("junta marca e nome, sem repetir a marca", () => {
    const scene = sceneOf(
      { slot: "mouse", produto_id: "logi" },
      { slot: "teclado", produto_id: "teclado" },
    );
    expect(groupProductNames("perifericos", scene, lookupNamed)).toEqual([
      "Logitech G305",
      "Keychron K2",
    ]);
  });

  it("conta os dois monitores e deixa de fora a peça que não carregou", () => {
    expect(groupProductNames("monitor", sceneOf(...monitor("lg", 2)), lookupNamed)).toEqual([
      "2× LG UltraGear 27GR75Q",
    ]);
    expect(groupProductNames("monitor", sceneOf(...monitor("sumiu")), lookupNamed)).toEqual([]);
    expect(groupProductNames("cadeira", sceneOf(...monitor("lg")), lookupNamed)).toEqual([]);
  });

  it("preenchido: o grupo e as peças; vazio: o convite a adicionar", () => {
    const scene = sceneOf(...monitor("lg"));
    const markers = buildSlotMarkers(
      assembleScene(scene, lookupNamed, REAL_MANIFEST),
    );
    const name = (groupId: SlotGroupId) => {
      const marker = markers.find((candidate) => candidate.groupId === groupId);
      if (!marker) {
        throw new Error(groupId);
      }
      return markerAccessibleName(marker, groupProductNames(groupId, scene, lookupNamed));
    };
    expect(name("monitor")).toBe("Monitor: LG UltraGear 27GR75Q");
    expect(name("cadeira")).toBe("Adicionar cadeira");
    expect(name("extras")).toBe("Adicionar extra");
  });

  it("extras pela metade: convida a adicionar e diz o que já tem", () => {
    const scene = sceneOf({ slot: "extra", produto_id: "luz" });
    const marker = markerOf("extras", assembleScene(scene, lookupNamed, REAL_MANIFEST));
    expect(markerAccessibleName(marker, groupProductNames("extras", scene, lookupNamed))).toBe(
      "Adicionar extra (Extras: Luminária de mesa)",
    );
  });

  it("deixa de fora a marca genérica das peças feitas à mão", () => {
    const scene = sceneOf({ slot: "extra", produto_id: "vaso" });
    expect(groupProductNames("extras", scene, lookupNamed)).toEqual(["Planta média"]);
  });
});

describe("nome acessível de cada grupo", () => {
  const catalog = new Map<string, PublicProduct>([
    ["h5", { ...product("h5", "pc_case", "pc_case_mid"), marca: "NZXT", nome: "H5 Flow" }],
    ["caixa", { ...product("caixa", "pc_case", null), marca: "Lian Li", nome: "Lancool 216" }],
    ["ryzen", { ...product("ryzen", "cpu", null), marca: "AMD", nome: "Ryzen 7 7800X3D" }],
    ["rtx", { ...product("rtx", "gpu", null), marca: "NVIDIA", nome: "GeForce RTX 4070" }],
    ["lg", { ...product("lg", "monitor", "monitor_27_flat"), marca: "LG", nome: "UltraGear 27GR75Q" }],
    ["k2", { ...product("k2", "keyboard", "keyboard_full"), marca: "Keychron", nome: "K2" }],
    ["g305", { ...product("g305", "mouse", "mouse_basic"), marca: "Logitech", nome: "Logitech G305" }],
    ["gx", { ...product("gx", "chair", "chair_gaming"), marca: "DXRacer", nome: "Formula" }],
    ["luz", { ...product("luz", "lamp", "lamp_desk"), marca: "", nome: "Luminária de mesa" }],
    ["vaso", { ...product("vaso", "plant", "plant_small"), marca: "Genérica", nome: "Planta média" }],
    ["quadro", { ...product("quadro", "poster", "poster_frame"), marca: "Genérico", nome: "Pôster 50×70" }],
  ]);
  const lookup: ProductLookup = (id) => catalog.get(id);

  function namesOf(itens: SceneItem[], lookupFor: ProductLookup = lookup, full = false): Record<SlotGroupId, string> {
    const scene = { ...createEmptyScene(), itens };
    const assembled = assembleScene(scene, lookupFor, REAL_MANIFEST);
    const markers = buildSlotMarkers(full ? withoutFreeExtra(assembled) : assembled);
    return Object.fromEntries(
      markers.map((marker) => [
        marker.groupId,
        markerAccessibleName(marker, groupProductNames(marker.groupId, scene, lookupFor)),
      ]),
    ) as Record<SlotGroupId, string>;
  }

  it("cena vazia: cada grupo convida a adicionar, com o nome da categoria", () => {
    expect(namesOf([])).toEqual({
      pc: "Adicionar PC",
      monitor: "Adicionar monitor",
      perifericos: "Adicionar teclado e mouse",
      cadeira: "Adicionar cadeira",
      extras: "Adicionar extra",
    });
  });

  it("cena cheia: cada grupo diz o nome dele e as peças, com marca e sem repetir", () => {
    expect(
      namesOf([
        { slot: "pc", produto_id: "h5", config: {} },
        ...monitor("lg", 2),
        { slot: "teclado", produto_id: "k2" },
        { slot: "mouse", produto_id: "g305" },
        { slot: "cadeira", produto_id: "gx" },
        ...extras("luz", "vaso", "quadro"),
      ], lookup, true),
    ).toEqual({
      pc: "PC: NZXT H5 Flow",
      monitor: "Monitor: 2× LG UltraGear 27GR75Q",
      perifericos: "Teclado e mouse: Keychron K2, Logitech G305",
      cadeira: "Cadeira: DXRacer Formula",
      extras: "Extras: Luminária de mesa, Planta média, Pôster 50×70",
    });
  });

  it("teclado e mouse: com um só, diz qual", () => {
    expect(namesOf([{ slot: "teclado", produto_id: "k2" }]).perifericos).toBe("Teclado e mouse: Keychron K2");
    expect(namesOf([{ slot: "mouse", produto_id: "g305" }]).perifericos).toBe("Teclado e mouse: Logitech G305");
  });

  it("extras: com uma ou duas superfícies ocupadas, convida a adicionar e lista o que já tem", () => {
    expect(namesOf(extras("vaso")).extras).toBe("Adicionar extra (Extras: Planta média)");
    expect(namesOf(extras("luz", "quadro")).extras).toBe("Adicionar extra (Extras: Luminária de mesa, Pôster 50×70)");
  });

  it("PC com peças internas: diz o gabinete desenhado, e as peças internas não viram nomes soltos", () => {
    const names = namesOf([{ slot: "pc", produto_id: "h5", config: { cpu: "ryzen", gpu: "rtx" } }]);
    expect(names.pc).toBe("PC: NZXT H5 Flow");
    expect(names.pc).not.toMatch(/Ryzen|RTX/);
    for (const groupId of ["monitor", "perifericos", "cadeira", "extras"] as const) {
      expect(names[groupId]).not.toMatch(/Ryzen|RTX/);
    }
  });

  it("peça sem modelo 3D (caixa genérica) tem o mesmo nome acessível", () => {
    expect(namesOf([{ slot: "pc", produto_id: "caixa", config: {} }]).pc).toBe("PC: Lian Li Lancool 216");
  });

  it("catálogo ainda carregando: nenhum nome fica vazio ou pela metade", () => {
    const names = namesOf(
      [{ slot: "pc", produto_id: "h5", config: {} }, ...monitor("lg"), ...extras("luz")],
      () => undefined,
    );
    expect(names).toEqual(namesOf([]));
  });

  it("todo nome é único entre os marcadores da mesma cena, e nunca termina em \": \"", () => {
    const scenes: SceneItem[][] = [
      [],
      [{ slot: "pc", produto_id: "h5", config: { cpu: "ryzen" } }, ...monitor("lg"), ...extras("luz")],
      [{ slot: "mouse", produto_id: "g305" }, { slot: "cadeira", produto_id: "gx" }, ...extras("luz", "vaso", "quadro")],
    ];
    for (const itens of scenes) {
      const names = Object.values(namesOf(itens));
      expect(new Set(names).size).toBe(names.length);
      for (const name of names) {
        expect(name).not.toMatch(/:\s*$|\(\s*\)/);
      }
    }
  });
});

describe("buildSlotMarkers em cada mesa", () => {
  const full: SceneItem[] = [
    pc,
    ...monitor("monitor-27", 2),
    { slot: "teclado", produto_id: "teclado" },
    { slot: "mouse", produto_id: "mouse" },
    { slot: "cadeira", produto_id: "cadeira" },
    ...extras("luminaria"),
  ];

  function markersOn(desk: DeskModelId, itens: SceneItem[]): SlotMarkerModel[] {
    const empty = createEmptyScene();
    return buildSlotMarkers(
      assembleScene({ ...empty, mesa: { ...empty.mesa, modelo: desk }, itens }, lookupAll, REAL_MANIFEST),
    );
  }

  function within([x, , z]: Vec3, rect: TopRect | null): boolean {
    return rect !== null && x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ;
  }

  it.each(DESK_MODEL_IDS)("%s: os marcadores da mesa ficam no tampo (o dos extras da L, no braço)", (desk) => {
    const layout = DESK_LAYOUTS[desk];
    for (const itens of [[], full]) {
      for (const marker of markersOn(desk, itens)) {
        const { position, surface } = marker.placement;
        if (surface === "desk") {
          // O braço da L é relativo à origem dela, que fica em (0, 0, 0).
          const rect = marker.groupId === "extras" && layout.arm ? layout.arm : mainTopRect(layout);
          expect(within(position, rect), `${marker.groupId} com ${itens.length} itens`).toBe(true);
          expect(position[1]).toBe(DESK_TOP_Y);
        }
        expect(marker.labelPosition[1]).toBeGreaterThan(position[1]);
        expect(marker.labelPosition[1]).toBeLessThan(ROOM.wallHeight);
      }
    }
  });

  it.each(DESK_MODEL_IDS)("%s: monitor, PC e cadeira apontam os encaixes da mesa", (desk) => {
    const anchors = DESK_ANCHORS[desk];
    const byGroup = new Map(markersOn(desk, []).map((marker) => [marker.groupId, marker.placement]));
    expect(byGroup.get("monitor")?.position).toEqual(anchors.monitor.position);
    expect(byGroup.get("pc")?.position).toEqual(anchors.pc.position);
    expect(byGroup.get("cadeira")).toEqual({ position: anchors.cadeira.position, surface: "floor" });
    expect(byGroup.get("extras")?.position).toEqual(anchors.extras.desk.position);
  });

  it.each(DESK_MODEL_IDS)("%s: com dois 27\", o marcador do PC segue o gabinete até o chão da mesa", (desk) => {
    const marker = markersOn(desk, full).find((candidate) => candidate.groupId === "pc");
    expect(marker?.placement).toEqual({ position: DESK_ANCHORS[desk].pcFloor.position, surface: "floor" });
    expect(marker?.labelPosition[1]).toBeLessThan(DESK_TOP_Y);
  });
});
