import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import {
  DESK_ANCHORS,
  ROOM,
  type AnchorSurface,
  type Vec3,
} from "@/lib/scene/anchors";
import { CASE_SIZES, MONITOR_FORMATS, MONITOR_SIZES } from "@/lib/pieces/options";
import { assembleScene, type AssembledScene } from "@/lib/scene/assembly";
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
  groupPieceNames,
  isMarkerActive,
  itemBoxes,
  markerAccessibleName,
  nextHighlight,
  shownMarkers,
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

/** Cena montada pelas peças, como a cena de edição faz. */
function layoutOf(itens: SceneItem[], manifest: ModelManifest | null = REAL_MANIFEST): AssembledScene {
  return assembleScene({ ...createEmptyScene(), itens }, manifest);
}

const EMPTY = layoutOf([]);

/**
 * A cena montada como se não sobrasse encaixe de extra (12 extras, ou tudo
 * cheio): a montagem põe o marcador no 1º pôster e marca os extras como
 * preenchidos. Com só 3 extras ainda sobra lugar na mesa.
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

type ExtraTipo = Extract<SceneItem, { slot: "extra" }>["tipo"];
type MonitorItem = Extract<SceneItem, { slot: "monitor" }>;

const extras = (...tipos: ExtraTipo[]): SceneItem[] => tipos.map((tipo) => ({ slot: "extra", tipo }));

/** Monitores pelo formato e pelas polegadas, em paisagem. */
const M24: MonitorItem = { slot: "monitor", formato: "plano", tamanho: 24, orientacao: "paisagem" };
const M27: MonitorItem = { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" };
const M32: MonitorItem = { slot: "monitor", formato: "plano", tamanho: 32, orientacao: "paisagem" };
const M34: MonitorItem = { slot: "monitor", formato: "ultrawide_plano", tamanho: 34, orientacao: "paisagem" };
const M38: MonitorItem = { slot: "monitor", formato: "ultrawide_curvo", tamanho: 38, orientacao: "paisagem" };
const M49: MonitorItem = { slot: "monitor", formato: "superwide_curvo", tamanho: 49, orientacao: "paisagem" };

/** Um monitor, ou dois iguais lado a lado. */
const monitor = (item: MonitorItem, quantidade: 1 | 2 = 1): SceneItem[] =>
  Array.from({ length: quantidade }, () => ({ ...item }));
const pc: SceneItem = { slot: "pc", tamanho: "medio" };
const keyboard: SceneItem = { slot: "teclado", formato: "65" };
const mouse: SceneItem = { slot: "mouse" };
const chair: SceneItem = { slot: "cadeira", tipo: "gamer" };

/** Cenas que passam o marcador dos extras por mesa, chão e parede e mudam o PC de lugar. */
const LAYOUTS: readonly MarkerLayout[] = [
  EMPTY,
  layoutOf([...extras("luminaria"), ...monitor(M27)]),
  layoutOf([...extras("luminaria", "planta"), ...monitor(M32), pc]),
  layoutOf([...extras("luminaria", "planta", "poster"), ...monitor(M38)]),
  layoutOf([...monitor(M27, 2), pc]),
];

/** Altura do rótulo do monitor na cena vazia: a padrão. */
const DEFAULT_MONITOR_LABEL = markerOf("monitor").labelPosition[1];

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
      ...monitor(M27),
      keyboard,
      chair,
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
    const layout = layoutOf([...monitor(M32)]);
    const top = layout.monitorTop ?? Number.POSITIVE_INFINITY;
    const { labelPosition } = markerOf("monitor", layout);
    expect(labelPosition[1]).toBeGreaterThan(top);
    expect(labelPosition[1]).toBeLessThan(top + 0.1);
    expect(labelPosition[1]).toBeGreaterThan(markerOf("monitor").labelPosition[1]);
  });

  it("não baixa o rótulo do monitor com um monitor mais baixo", () => {
    for (const small of [M24, { ...M34, tamanho: 29 }]) {
      const layout = layoutOf([...monitor(small)]);
      expect(layout.monitorTop).toBeLessThan(MONITOR_27_TOP);
      const low = markerOf("monitor", layout);
      expect(low.filled).toBe(true);
      expect(low.labelPosition).toEqual(markerOf("monitor").labelPosition);
    }
  });

  it("não mexe nos outros rótulos por causa do monitor", () => {
    const withMonitor = buildSlotMarkers(layoutOf([...monitor(M27)]));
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
    ["monitor", monitor(M27, 2), "Monitor"],
    ["perifericos", [keyboard], "Periféricos"],
    ["perifericos", [mouse], "Periféricos"],
    ["cadeira", [chair], "Cadeira"],
  ] as const)("%s: mostra o nome do grupo", (groupId, itens, label) => {
    const marker = markerOf(groupId, layoutOf([...itens]));
    expect(marker).toMatchObject({ label, groupLabel: label, filled: true });
  });

  it("preencher um grupo não muda o rótulo dos outros", () => {
    const markers = buildSlotMarkers(layoutOf([chair]));
    expect(markers.filter((marker) => marker.filled).map((marker) => marker.groupId)).toEqual(["cadeira"]);
  });

  it("extras: convida a adicionar enquanto houver superfície livre", () => {
    const sets: ExtraTipo[][] = [["luminaria"], ["planta"], ["luminaria", "poster"], ["planta", "poster"]];
    for (const tipos of sets) {
      const marker = markerOf("extras", layoutOf(extras(...tipos)));
      expect(marker, tipos.join(" + ")).toMatchObject({
        label: "Adicionar decoração",
        filled: false,
      });
    }
  });

  it("extras: com as três superfícies ocupadas ainda sobra lugar; sem encaixe livre, mostra \"Decoração\"", () => {
    const layout = layoutOf(extras("headset", "planta", "poster"));
    expect(markerOf("extras", layout)).toMatchObject({ label: "Adicionar decoração", filled: false });
    expect(markerOf("extras", withoutFreeExtra(layout))).toMatchObject({ label: "Decoração", filled: true });
  });

  it("com os modelos 3D ainda carregando, as peças viram caixas e os marcadores dizem o mesmo", () => {
    const itens = [pc, ...monitor(M27), keyboard, chair, ...extras("luminaria", "planta", "poster")];
    // As caixas têm as medidas dos modelos arredondadas: o lugar muda por milímetros, a superfície não.
    const summary = (layout: MarkerLayout) =>
      buildSlotMarkers(layout).map(({ groupId, label, filled, placement }) => ({
        groupId,
        label,
        filled,
        surface: placement.surface,
      }));
    expect(summary(layoutOf(itens, null))).toEqual(summary(layoutOf(itens)));
    expect(buildSlotMarkers(layoutOf(itens, null)).filter((marker) => marker.filled)).toHaveLength(4);
  });

  it("o nome acessível sempre começa pelo texto visível", () => {
    const itens: SceneItem[] = [
      pc,
      ...monitor(M27),
      mouse,
      chair,
      ...extras("luminaria", "planta", "poster"),
    ];
    const scenes = [[], itens, itens.slice(0, 3), [...extras("luminaria")]];
    for (const sceneItens of scenes) {
      const scene = { ...createEmptyScene(), itens: sceneItens };
      for (const marker of buildSlotMarkers(layoutOf(sceneItens))) {
        const names = groupPieceNames(marker.groupId, scene);
        expect(markerAccessibleName(marker, names).startsWith(marker.label)).toBe(true);
      }
    }
  });
});

function extrasPlacement(...tipos: ExtraTipo[]) {
  return markerOf("extras", layoutOf(extras(...tipos))).placement;
}

describe("buildSlotMarkers segue a cena montada (manifesto real)", () => {
  it("leva o marcador de extras à próxima superfície livre conforme os extras desenhados", () => {
    const surfaceOf = (...tipos: ExtraTipo[]): AnchorSurface => extrasPlacement(...tipos).surface;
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
    expect(deskMarker(...monitor(M27))).toEqual({ position: DESK_ANCHORS.desk_120.extras.desk.position, surface: "desk" });
    expect(deskMarker(...monitor(M32))).toEqual({ position: DESK_ANCHORS.desk_120.extras.desk.position, surface: "desk" });
    for (const wide of [monitor(M34), monitor(M27, 2)]) {
      expect(deskMarker(...wide, ...extras("planta"))).toEqual({
        position: DESK_ANCHORS.desk_120.extraFront.position,
        surface: "desk",
      });
    }
  });

  it("aponta o marcador dos extras para onde a luminária acaba de ir", () => {
    for (const wide of [monitor(M27), monitor(M34), monitor(M27, 2)]) {
      const before = markerOf("extras", layoutOf(wide)).placement.position;
      const after = layoutOf([...wide, ...extras("luminaria")]);
      const lamp = after.items.find((item) => item.key === "extra-luminaria-1");
      expect(lamp?.position).toEqual(before);
    }
  });

  it("aponta o PC onde o gabinete está: na mesa ou no chão, embaixo dela", () => {
    expect(markerOf("pc", layoutOf([pc, ...monitor(M27)])).placement).toEqual({
      position: DESK_ANCHORS.desk_120.pc.position,
      surface: "desk",
    });
    for (const wide of [monitor(M32), monitor(M34), monitor(M27, 2)]) {
      const layout = layoutOf([pc, ...wide]);
      const drawn = layout.items.find((item) => item.key === "pc");
      expect(markerOf("pc", layout).placement).toEqual({ position: DESK_ANCHORS.desk_120.pcFloor.position, surface: "floor" });
      expect(drawn?.position).toEqual(DESK_ANCHORS.desk_120.pcFloor.position);
    }
  });

  it("sem PC escolhido, aponta onde o gabinete entraria", () => {
    expect(markerOf("pc", layoutOf([...monitor(M27)])).placement.surface).toBe("desk");
    expect(markerOf("pc", layoutOf([...monitor(M27, 2)])).placement).toEqual({
      position: DESK_ANCHORS.desk_120.pcFloor.position,
      surface: "floor",
    });
  });

  it("deixa o rótulo do PC no chão abaixo do tampo da mesa", () => {
    const marker = markerOf("pc", layoutOf([pc, ...monitor(M27, 2)]));
    expect(marker.labelPosition[1]).toBeLessThan(DESK_TOP_Y);
  });

  it("o extra desenhado em caixa (modelos ainda carregando) ocupa a superfície do mesmo jeito", () => {
    const layout = layoutOf(extras("luminaria"), null);
    expect([...layout.usedExtraSurfaces]).toEqual(["desk"]);
    expect([...layoutOf(extras("luminaria")).usedExtraSurfaces]).toEqual(["desk"]);
    expect(markerOf("extras", layout).placement.surface).toBe("floor");
  });

  it.each(MONITOR_FORMATS.flatMap((formato) => MONITOR_SIZES[formato].map((tamanho) => [formato, tamanho] as const)))(
    "deixa o rótulo do monitor acima do topo desenhado e abaixo do teto (%s de %i\", um e dois, com e sem o modelo)",
    (formato, tamanho) => {
      for (const quantidade of [1, 2] as const) {
        for (const manifest of [REAL_MANIFEST, null]) {
          const layout = layoutOf([...monitor({ ...M27, formato, tamanho }, quantidade)], manifest);
          const top = layout.monitorTop;
          if (top === null) {
            throw new Error(`monitor ${formato} ${tamanho} não foi desenhado`);
          }
          const label = markerOf("monitor", layout);
          // Acima do topo, sem subir além do necessário, e nunca abaixo da altura padrão (monitor baixo).
          expect(label.labelPosition[1]).toBeGreaterThan(top);
          expect(label.labelPosition[1]).toBeLessThan(Math.max(top + 0.1, DEFAULT_MONITOR_LABEL + 1e-9));
          expect(label.labelPosition[1]).toBeGreaterThanOrEqual(DEFAULT_MONITOR_LABEL);
          expect(label.labelPosition[1]).toBeLessThan(ROOM.wallHeight);
        }
      }
    },
  );

  it("com o gabinete na mesa, sobe o rótulo do PC acima do topo dele, para não cobrir o vidro", () => {
    const empty = markerOf("pc");
    const layout = layoutOf([pc, ...monitor(M27)]);
    const marker = markerOf("pc", layout);
    expect(layout.pcTop).toBeCloseTo(DESK_TOP_Y + 0.45, 6);
    expect(marker.placement.surface).toBe("desk");
    expect(marker.labelPosition[1]).toBeGreaterThan(layout.pcTop ?? Number.POSITIVE_INFINITY);
    expect(marker.labelPosition[1]).toBeLessThan((layout.pcTop ?? 0) + 0.1);
    expect(marker.labelPosition[1]).toBeGreaterThan(empty.labelPosition[1]);
  });

  it("com o gabinete no chão, deixa o rótulo do PC acima do topo dele e abaixo do tampo", () => {
    const layout = layoutOf([pc, ...monitor(M27, 2)]);
    const marker = markerOf("pc", layout);
    expect(marker.placement.surface).toBe("floor");
    expect(layout.pcTop).toBeCloseTo(0.45, 6);
    expect(marker.labelPosition[1]).toBeGreaterThan(0.45);
    expect(marker.labelPosition[1]).toBeLessThan(0.55);
    expect(marker.labelPosition[1]).toBeLessThan(DESK_TOP_Y);
  });

  it.each(CASE_SIZES)("usa a altura desenhada do gabinete %s, com ou sem o modelo", (tamanho) => {
    const height = { compacto: 0.3, mini: 0.4, medio: 0.45, grande: 0.58 }[tamanho];
    for (const manifest of [REAL_MANIFEST, null]) {
      const layout = layoutOf([{ slot: "pc", tamanho }], manifest);
      expect(layout.pcTop).toBeCloseTo(DESK_TOP_Y + height, 6);
      const { labelPosition } = markerOf("pc", layout);
      expect(labelPosition[1]).toBeGreaterThan(layout.pcTop ?? Number.POSITIVE_INFINITY);
      expect(labelPosition[1]).toBeLessThan((layout.pcTop ?? 0) + 0.1);
    }
  });

  it("não mexe nos outros rótulos por causa do gabinete", () => {
    const withPc = buildSlotMarkers(layoutOf([pc]));
    buildSlotMarkers(EMPTY).forEach((marker, index) => {
      if (marker.groupId !== "pc") {
        expect(withPc[index]).toEqual(marker);
      }
    });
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

describe("shownMarkers", () => {
  const all = SLOT_GROUPS.map((group) => ({ groupId: group.id }));
  const quiet = { empty: false, piece: null, hovered: null, focused: null };
  const ids = (list: readonly { groupId: SlotGroupId }[]) => list.map((marker) => marker.groupId);

  it("com a cena vazia, todos", () => {
    expect(ids(shownMarkers(all, { ...quiet, empty: true }))).toEqual(ids(all));
  });

  it("com peças e o ponteiro longe, nenhum", () => {
    expect(shownMarkers(all, quiet)).toEqual([]);
  });

  it("com o ponteiro na peça, só o do grupo dela; o rótulo sob o ponteiro ou com foco fica", () => {
    expect(ids(shownMarkers(all, { ...quiet, piece: "monitor" }))).toEqual(["monitor"]);
    expect(ids(shownMarkers(all, { ...quiet, hovered: "pc", focused: "cadeira" }))).toEqual([
      "pc",
      "cadeira",
    ]);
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
      ...monitor(M27, 2),
      keyboard,
      mouse,
      chair,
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

  it("parte do centro da base, com as medidas do modelo", () => {
    const [box, ...rest] = boxes("pc", layoutOf([{ slot: "pc", tamanho: "grande" }]));
    expect(rest).toEqual([]);
    const [x, y, z] = DESK_ANCHORS.desk_120.pc.position;
    expect(box?.min[1]).toBeCloseTo(y, 6);
    expect(box?.max[1]).toBeCloseTo(y + 0.58, 6);
    expect(((box?.min[0] ?? 0) + (box?.max[0] ?? 0)) / 2).toBeCloseTo(x, 6);
    expect(((box?.min[2] ?? 0) + (box?.max[2] ?? 0)) / 2).toBeCloseTo(z, 6);
  });

  it.each(["gamer", "ergonomica"] as const)("cadeira %s: assento embaixo e, acima dele, só o encosto, virado para a frente do quarto", (tipo) => {
    const layout = layoutOf([{ slot: "cadeira", tipo }]);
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
    // A caixa fica 7 cm para trás da origem (o eixo do pistão), como diz docs/MODELOS_3D.md.
    expect((seat.min[2] + seat.max[2]) / 2).toBeCloseTo(z + 0.07, 2);
    expect(backrest.min[0]).toBeCloseTo(seat.min[0], 6);
  });

  it("cadeira sem o modelo (a caixa, enquanto os modelos carregam) continua uma caixa só", () => {
    expect(boxes("cadeira", layoutOf([chair], null))).toHaveLength(1);
  });

  it("o pôster fica rente à parede de fundo", () => {
    const [box] = boxes("extra-poster-1", layoutOf(extras("poster")));
    expect(box?.min[2]).toBeCloseTo(ROOM.backWallZ, 6);
    expect(box?.min[1]).toBeCloseTo(1.3, 6);
    expect(box?.max[2]).toBeGreaterThan(ROOM.backWallZ);
  });
});

describe("nome acessível do marcador", () => {
  const sceneOf = (...itens: SceneItem[]) => ({ ...createEmptyScene(), itens });

  it("diz as peças do grupo em português, na ordem da cena", () => {
    const scene = sceneOf({ slot: "mouse", cor: "#ffffff" }, { slot: "teclado", formato: "tkl", cor: "#7b2cbf" });
    expect(groupPieceNames("perifericos", scene)).toEqual(["Mouse branco", "Teclado TKL roxo"]);
  });

  it("conta os dois monitores iguais, diz cada um dos diferentes e deixa de fora o que não coube", () => {
    expect(groupPieceNames("monitor", sceneOf(...monitor(M27, 2)))).toEqual(['2× Monitor plano de 27" preto']);
    expect(groupPieceNames("monitor", sceneOf(M27, { ...M24, orientacao: "retrato" }))).toEqual([
      'Monitor plano de 27" preto',
      'Monitor plano de 24" preto',
    ]);
    expect(groupPieceNames("monitor", sceneOf(...monitor(M49, 2)))).toEqual(['Monitor superwide curvo de 49" preto']);
    expect(groupPieceNames("cadeira", sceneOf(M27))).toEqual([]);
  });

  it("preenchido: o grupo e as peças; vazio: o convite a adicionar", () => {
    const scene = sceneOf(M34);
    const markers = buildSlotMarkers(assembleScene(scene, REAL_MANIFEST));
    const name = (groupId: SlotGroupId) => {
      const marker = markers.find((candidate) => candidate.groupId === groupId);
      if (!marker) {
        throw new Error(groupId);
      }
      return markerAccessibleName(marker, groupPieceNames(groupId, scene));
    };
    expect(name("monitor")).toBe('Monitor: Monitor ultrawide plano de 34" preto');
    expect(name("cadeira")).toBe("Adicionar cadeira");
    expect(name("extras")).toBe("Adicionar decoração");
  });

  it("extras pela metade: convida a adicionar e diz o que já tem", () => {
    const scene = sceneOf({ slot: "extra", tipo: "luminaria", variante: "cogumelo" });
    const marker = markerOf("extras", assembleScene(scene, REAL_MANIFEST));
    expect(markerAccessibleName(marker, groupPieceNames("extras", scene))).toBe(
      "Adicionar decoração (Decoração: Luminária cogumelo branca)",
    );
  });
});

describe("nome acessível de cada grupo", () => {
  function namesOf(itens: SceneItem[], manifest: ModelManifest | null = REAL_MANIFEST, full = false): Record<SlotGroupId, string> {
    const scene = { ...createEmptyScene(), itens };
    const assembled = assembleScene(scene, manifest);
    const markers = buildSlotMarkers(full ? withoutFreeExtra(assembled) : assembled);
    return Object.fromEntries(
      markers.map((marker) => [marker.groupId, markerAccessibleName(marker, groupPieceNames(marker.groupId, scene))]),
    ) as Record<SlotGroupId, string>;
  }

  const FULL: SceneItem[] = [
    { slot: "pc", tamanho: "medio", estilo: "vidro", placa_de_video: { ventoinhas: 3 } },
    ...monitor(M27, 2),
    keyboard,
    mouse,
    { slot: "cadeira", tipo: "gamer", cor: "#d62828" },
    ...extras("luminaria", "planta", "poster"),
  ];

  it("cena vazia: cada grupo convida a adicionar, com o nome da categoria", () => {
    expect(namesOf([])).toEqual({
      pc: "Adicionar PC",
      monitor: "Adicionar monitor",
      perifericos: "Adicionar periféricos",
      cadeira: "Adicionar cadeira",
      extras: "Adicionar decoração",
    });
  });

  it("cena cheia: cada grupo diz o nome dele e as peças, em português", () => {
    expect(namesOf(FULL, REAL_MANIFEST, true)).toEqual({
      pc: "PC: Gabinete torre média preto com frente de vidro",
      monitor: 'Monitor: 2× Monitor plano de 27" preto',
      perifericos: "Periféricos: Teclado 65% preto, Mouse preto",
      cadeira: "Cadeira: Cadeira gamer vermelha",
      extras: "Decoração: Luminária articulada preta, Planta pequena em vaso branco, Pôster A3 com moldura preta",
    });
  });

  it("teclado e mouse: com um só, diz qual", () => {
    expect(namesOf([keyboard]).perifericos).toBe("Periféricos: Teclado 65% preto");
    expect(namesOf([mouse]).perifericos).toBe("Periféricos: Mouse preto");
  });

  it("extras: com uma ou duas superfícies ocupadas, convida a adicionar e lista o que já tem", () => {
    expect(namesOf(extras("planta")).extras).toBe("Adicionar decoração (Decoração: Planta pequena em vaso branco)");
    expect(namesOf(extras("luminaria", "poster")).extras).toBe(
      "Adicionar decoração (Decoração: Luminária articulada preta, Pôster A3 com moldura preta)",
    );
  });

  it("PC com placa de vídeo: diz o gabinete, e a placa não vira nome solto em outro grupo", () => {
    const names = namesOf([{ slot: "pc", tamanho: "grande", placa_de_video: { ventoinhas: 2, cor: "#ffffff" } }]);
    expect(names.pc).toBe("PC: Gabinete torre grande preto");
    for (const groupId of ["monitor", "perifericos", "cadeira", "extras"] as const) {
      expect(names[groupId]).not.toMatch(/Placa|vídeo/);
    }
  });

  it("com os modelos 3D ainda carregando (as peças em caixa), os nomes ficam iguais", () => {
    expect(namesOf(FULL, null, true)).toEqual(namesOf(FULL, REAL_MANIFEST, true));
    expect(namesOf(FULL, null)).toEqual(namesOf(FULL));
  });

  it("todo nome é único entre os marcadores da mesma cena, e nunca termina em \": \"", () => {
    const scenes: SceneItem[][] = [
      [],
      [pc, ...monitor(M27), ...extras("luminaria")],
      [mouse, chair, ...extras("luminaria", "planta", "poster")],
      FULL,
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
    ...monitor(M27, 2),
    keyboard,
    mouse,
    chair,
    ...extras("luminaria"),
  ];

  function markersOn(desk: DeskModelId, itens: SceneItem[]): SlotMarkerModel[] {
    const empty = createEmptyScene();
    return buildSlotMarkers(
      assembleScene({ ...empty, mesa: { ...empty.mesa, modelo: desk }, itens }, REAL_MANIFEST),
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
