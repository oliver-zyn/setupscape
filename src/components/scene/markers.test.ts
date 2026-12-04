import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { SCALE_MAX } from "@/lib/models/contract";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import {
  DESK,
  EXTRA_ANCHORS,
  EXTRA_DESK_FRONT_ANCHOR,
  PC_FLOOR_ANCHOR,
  ROOM,
  SLOT_ANCHORS,
  type AnchorSurface,
} from "@/lib/scene/anchors";
import { assembleScene, type ProductLookup } from "@/lib/scene/assembly";
import { createEmptyScene, type SceneItem } from "@/lib/scene/schema";
import { SLOT_GROUPS, type SlotGroupId } from "@/lib/scene/slots";
import {
  buildSlotMarkers,
  isMarkerActive,
  nextHighlight,
  type MarkerHighlight,
  type MarkerLayout,
  type SlotMarkerModel,
} from "./markers";

/** Topo do `monitor_27_flat` (0,466 m) sobre a mesa. */
const MONITOR_27_TOP = DESK.topHeight + 0.466;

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
  product("luminaria", "lamp", "lamp_desk"),
  product("headset", "headset", "headset_basic"),
  product("planta", "plant", "plant_small"),
  product("poster", "poster", "poster_frame"),
  product("monitor-27", "monitor", "monitor_27_flat"),
  product("monitor-32", "monitor", "monitor_27_flat", { escala: { x: 1.19, y: 1.19 } }),
  product("monitor-34", "monitor", "monitor_27_flat", { escala: { x: 1.33, y: 1.01 } }),
  product("monitor-caixa", "monitor", null, { escala: { x: 1.19, y: 1.19 } }),
  product("monitor-maximo", "monitor", "monitor_27_flat", { escala: { x: 1, y: SCALE_MAX } }),
];
const BY_ID = new Map(PRODUCTS.map((item) => [item.id, item]));
const lookupAll: ProductLookup = (id) => BY_ID.get(id);

/** Cena montada pelas peças, como a cena de edição faz. */
function layoutOf(itens: SceneItem[], lookup: ProductLookup = lookupAll): MarkerLayout {
  return assembleScene({ ...createEmptyScene(), itens }, lookup, REAL_MANIFEST);
}

const EMPTY = layoutOf([]);

function markerOf(groupId: SlotGroupId, layout: MarkerLayout = EMPTY): SlotMarkerModel {
  const marker = buildSlotMarkers(layout).find((candidate) => candidate.groupId === groupId);
  if (!marker) {
    throw new Error(`sem marcador para ${groupId}`);
  }
  return marker;
}

const extras = (...ids: string[]): SceneItem[] =>
  ids.map((produto_id) => ({ slot: "extra", produto_id }));
const monitor = (produto_id: string, quantidade: 1 | 2 = 1): SceneItem => ({
  slot: "monitor",
  produto_id,
  quantidade,
});
const pc: SceneItem = { slot: "pc", produto_id: "gabinete", config: {} };

/** Cenas que passam o marcador dos extras por mesa, chão e parede e mudam o PC de lugar. */
const LAYOUTS: readonly MarkerLayout[] = [
  EMPTY,
  layoutOf([...extras("luminaria"), monitor("monitor-27")]),
  layoutOf([...extras("luminaria", "planta"), monitor("monitor-32"), pc]),
  layoutOf([...extras("luminaria", "planta", "poster"), monitor("monitor-maximo")]),
  layoutOf([monitor("monitor-27", 2), pc]),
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
      expect(marker.actionLabel).toBe(marker.label);
      expect(marker.filled).toBe(false);
    }
  });

  it("dá um rótulo diferente a cada grupo, vazio ou preenchido", () => {
    const full = layoutOf([
      pc,
      monitor("monitor-27"),
      { slot: "teclado", produto_id: "teclado" },
      { slot: "cadeira", produto_id: "cadeira" },
      ...extras("luminaria", "planta", "poster"),
    ]);
    for (const layout of [EMPTY, full]) {
      const markers = buildSlotMarkers(layout);
      expect(new Set(markers.map((marker) => marker.label)).size).toBe(markers.length);
      expect(new Set(markers.map((marker) => marker.actionLabel)).size).toBe(markers.length);
    }
  });

  it("deixa a ponta da haste abaixo do teto, mesmo com o marcador na parede", () => {
    for (const layout of LAYOUTS) {
      for (const marker of buildSlotMarkers(layout)) {
        expect(marker.labelPosition[1]).toBeLessThan(ROOM.wallHeight);
      }
    }
  });

  it("põe o rótulo na ponta da haste, acima do disco", () => {
    for (const layout of [...LAYOUTS, { ...EMPTY, monitorTop: 1.3 }]) {
      for (const marker of buildSlotMarkers(layout)) {
        const [x, y, z] = marker.placement.position;
        expect(marker.labelHeight).toBeGreaterThan(0);
        expect(marker.labelPosition).toEqual([x, y + marker.labelHeight, z]);
      }
    }
  });

  it("deixa o rótulo do monitor acima do topo do monitor de 27\" sem monitor", () => {
    const { labelPosition } = markerOf("monitor");
    expect(labelPosition[1]).toBeGreaterThan(MONITOR_27_TOP);
  });

  it("sobe o rótulo do monitor acima de um monitor maior", () => {
    const top = DESK.topHeight + 0.56;
    const { labelPosition } = markerOf("monitor", { ...EMPTY, monitorTop: top });
    expect(labelPosition[1]).toBeGreaterThan(top);
    expect(labelPosition[1]).toBeLessThan(top + 0.1);
  });

  it("não baixa o rótulo do monitor com um monitor pequeno", () => {
    const low = markerOf("monitor", { ...EMPTY, monitorTop: DESK.topHeight + 0.2 });
    expect(low.labelHeight).toBe(markerOf("monitor").labelHeight);
  });

  it("não mexe nos outros rótulos por causa do monitor", () => {
    const tall = buildSlotMarkers({ ...EMPTY, monitorTop: 1.5 });
    buildSlotMarkers(EMPTY).forEach((marker, index) => {
      if (marker.groupId !== "monitor") {
        expect(tall[index]).toEqual(marker);
      }
    });
  });
});

describe("buildSlotMarkers: rótulo do grupo preenchido", () => {
  it.each([
    ["pc", [pc], "PC", "Trocar PC"],
    ["monitor", [monitor("monitor-27", 2)], "Monitor", "Trocar monitor"],
    ["perifericos", [{ slot: "teclado", produto_id: "teclado" }], "Teclado e mouse", "Trocar teclado e mouse"],
    ["perifericos", [{ slot: "mouse", produto_id: "mouse" }], "Teclado e mouse", "Trocar teclado e mouse"],
    ["cadeira", [{ slot: "cadeira", produto_id: "cadeira" }], "Cadeira", "Trocar cadeira"],
  ] as const)("%s: mostra o nome do grupo e o nome acessível de trocar", (groupId, itens, label, action) => {
    const marker = markerOf(groupId, layoutOf([...itens]));
    expect(marker).toMatchObject({ label, actionLabel: action, filled: true });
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
        actionLabel: "Adicionar extra",
        filled: false,
      });
    }
  });

  it("extras: com as três superfícies ocupadas, mostra \"Extras\"", () => {
    const marker = markerOf("extras", layoutOf(extras("headset", "planta", "poster")));
    expect(marker).toMatchObject({ label: "Extras", actionLabel: "Trocar extras", filled: true });
  });

  it("peça que ainda não carregou não conta como preenchida", () => {
    const markers = buildSlotMarkers(
      layoutOf([pc, monitor("monitor-27"), ...extras("luminaria", "planta", "poster")], () => undefined),
    );
    expect(markers).toEqual(buildSlotMarkers(EMPTY));
  });

  it("o nome acessível sempre contém o texto visível", () => {
    const full = layoutOf([
      pc,
      monitor("monitor-27"),
      { slot: "mouse", produto_id: "mouse" },
      { slot: "cadeira", produto_id: "cadeira" },
      ...extras("luminaria", "planta", "poster"),
    ]);
    for (const layout of [...LAYOUTS, full]) {
      for (const marker of buildSlotMarkers(layout)) {
        expect(marker.actionLabel.toLowerCase()).toContain(marker.label.toLowerCase());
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
    expect(surfaceOf("luminaria", "planta", "poster")).toBe("wall");
  });

  it("aponta os encaixes fixos do chão e da parede", () => {
    expect(extrasPlacement("luminaria")).toEqual({ position: EXTRA_ANCHORS.floor.position, surface: "floor" });
    expect(extrasPlacement("luminaria", "planta")).toEqual({
      position: EXTRA_ANCHORS.wall.position,
      surface: "wall",
    });
  });

  it("aponta o encaixe que o extra da mesa vai usar: socket_extra ou a frente à esquerda", () => {
    const deskMarker = (...itens: SceneItem[]) => markerOf("extras", layoutOf(itens)).placement;
    expect(deskMarker()).toEqual({ position: EXTRA_ANCHORS.desk.position, surface: "desk" });
    expect(deskMarker(monitor("monitor-27"))).toEqual({ position: EXTRA_ANCHORS.desk.position, surface: "desk" });
    expect(deskMarker(monitor("monitor-32"))).toEqual({ position: EXTRA_ANCHORS.desk.position, surface: "desk" });
    for (const wide of [monitor("monitor-34"), monitor("monitor-27", 2)]) {
      expect(deskMarker(wide, ...extras("planta"))).toEqual({
        position: EXTRA_DESK_FRONT_ANCHOR.position,
        surface: "desk",
      });
    }
  });

  it("aponta o marcador dos extras para onde a luminária acaba de ir", () => {
    for (const wide of [monitor("monitor-27"), monitor("monitor-34"), monitor("monitor-27", 2)]) {
      const before = markerOf("extras", layoutOf([wide])).placement.position;
      const after = assembleScene(
        { ...createEmptyScene(), itens: [wide, ...extras("luminaria")] },
        lookupAll,
        REAL_MANIFEST,
      );
      const lamp = after.items.find((item) => item.key === "extra-luminaria");
      expect(lamp?.position).toEqual(before);
    }
  });

  it("aponta o PC onde o gabinete está: na mesa ou no chão, embaixo dela", () => {
    expect(markerOf("pc", layoutOf([pc, monitor("monitor-27")])).placement).toEqual({
      position: SLOT_ANCHORS.pc[0].position,
      surface: "desk",
    });
    for (const wide of [monitor("monitor-32"), monitor("monitor-34"), monitor("monitor-27", 2)]) {
      const layout = layoutOf([pc, wide]);
      const drawn = layout.items.find((item) => item.key === "pc");
      expect(markerOf("pc", layout).placement).toEqual({ position: PC_FLOOR_ANCHOR.position, surface: "floor" });
      expect(drawn?.position).toEqual(PC_FLOOR_ANCHOR.position);
    }
  });

  it("sem PC escolhido, aponta onde o gabinete entraria", () => {
    expect(markerOf("pc", layoutOf([monitor("monitor-27")])).placement.surface).toBe("desk");
    expect(markerOf("pc", layoutOf([monitor("monitor-27", 2)])).placement).toEqual({
      position: PC_FLOOR_ANCHOR.position,
      surface: "floor",
    });
  });

  it("deixa o rótulo do PC no chão abaixo do tampo da mesa", () => {
    const marker = markerOf("pc", layoutOf([pc, monitor("monitor-27", 2)]));
    expect(marker.labelPosition[1]).toBeLessThan(DESK.topHeight);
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
        const layout = layoutOf([monitor(produto_id, quantidade)]);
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
    const layout = layoutOf([monitor("monitor-maximo")]);
    const label = markerOf("monitor", layout);
    expect(label.labelPosition[1]).toBeGreaterThan(layout.monitorTop ?? Number.POSITIVE_INFINITY);
    expect(label.labelPosition[1]).toBeLessThan(ROOM.wallHeight);
  });

  it("com o gabinete na mesa, sobe o rótulo do PC acima do topo dele, para não cobrir o vidro", () => {
    const empty = markerOf("pc");
    const layout = layoutOf([pc, monitor("monitor-27")]);
    const marker = markerOf("pc", layout);
    expect(layout.pcTop).toBeCloseTo(DESK.topHeight + 0.45, 6);
    expect(marker.placement.surface).toBe("desk");
    expect(marker.labelPosition[1]).toBeGreaterThan(layout.pcTop ?? Number.POSITIVE_INFINITY);
    expect(marker.labelPosition[1]).toBeLessThan((layout.pcTop ?? 0) + 0.1);
    expect(marker.labelHeight).toBeGreaterThan(empty.labelHeight);
  });

  it("com o gabinete no chão, deixa o rótulo do PC acima do topo dele e abaixo do tampo", () => {
    const layout = layoutOf([pc, monitor("monitor-27", 2)]);
    const marker = markerOf("pc", layout);
    expect(marker.placement.surface).toBe("floor");
    expect(layout.pcTop).toBeCloseTo(0.45, 6);
    expect(marker.labelPosition[1]).toBeGreaterThan(0.45);
    expect(marker.labelPosition[1]).toBeLessThan(0.55);
    expect(marker.labelPosition[1]).toBeLessThan(DESK.topHeight);
  });

  it("usa a altura desenhada do gabinete: escalado ou em caixa", () => {
    const tall = layoutOf([{ slot: "pc", produto_id: "gabinete-alto", config: {} }]);
    expect(tall.pcTop).toBeCloseTo(DESK.topHeight + 0.45 * 1.3, 6);
    expect(markerOf("pc", tall).labelPosition[1]).toBeGreaterThan(tall.pcTop ?? Number.POSITIVE_INFINITY);
    const boxed = layoutOf([{ slot: "pc", produto_id: "gabinete-caixa", config: {} }]);
    expect(boxed.pcTop).toBeCloseTo(DESK.topHeight + 0.45, 6);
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
    const layout = layoutOf([monitor("monitor-34")], () => undefined);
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
