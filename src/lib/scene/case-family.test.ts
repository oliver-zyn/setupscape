import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildSlotMarkers, itemBoxes, type Box3D } from "@/components/scene/markers";
import { CASE_MODEL_IDS, CASE_MODELS, type CaseModelId } from "@/lib/models/case-models";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import {
  CHAIR_TYPES,
  type CaseShape,
  type ChairType,
  type DeskmatSize,
  type MonitorFormat,
} from "@/lib/pieces/options";
import { DESK_ANCHORS, ROOM } from "./anchors";
import { assembleScene, sizeOf, type AssembledItem, type AssembledScene, type ModelBody } from "./assembly";
import { PC_LEG_GAP, PC_MOUSE_GAP } from "./assembly-pc";
import { footprint, overlaps } from "./assembly-peripherals";
import { deskSolids } from "./desk-solids";
import { DESK_LAYOUTS, DESK_MODEL_IDS, DESK_TOP_Y, mainTopRect, type DeskModelId } from "./desks";
import { framingBoxes } from "./framing-subject";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";

const EPS = 1e-9;
const ROOT = process.cwd();

const MANIFEST: ModelManifest = (() => {
  const file = path.join(ROOT, "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

/** O formato de cada modelo da família: o tamanho e, na torre média, o estilo. */
const CASE_SHAPES: Readonly<Record<CaseModelId, CaseShape>> = {
  pc_case_mid: { tamanho: "medio" },
  case_mid_mesh: { tamanho: "medio", estilo: "malha" },
  case_mid_glass: { tamanho: "medio", estilo: "vidro" },
  case_panoramic: { tamanho: "medio", estilo: "panoramico" },
  case_compact: { tamanho: "compacto" },
  case_mini: { tamanho: "mini" },
  case_full: { tamanho: "grande" },
};

type PcItem = Extract<SceneItem, { slot: "pc" }>;

function pcItem(id: CaseModelId, fields: Partial<Omit<PcItem, "slot">> = {}): SceneItem {
  return { slot: "pc", ...CASE_SHAPES[id], placa_de_video: { ventoinhas: 3 }, ...fields };
}

const monitors = (formato: MonitorFormat, tamanho: number, count: number): SceneItem[] =>
  Array.from({ length: count }, () => ({ slot: "monitor", formato, tamanho, orientacao: "paisagem" }));
const KEYBOARD: SceneItem = { slot: "teclado", formato: "full" };
const MOUSE: SceneItem = { slot: "mouse" };
const mat = (tamanho: DeskmatSize): SceneItem => ({ slot: "tapete", tamanho });
const chair = (tipo: ChairType): SceneItem => ({ slot: "cadeira", tipo });

const MONITOR_SETS = {
  "sem monitor": [],
  'um 27"': monitors("plano", 27, 1),
  'dois 27"': monitors("plano", 27, 2),
  'um 34"': monitors("ultrawide_plano", 34, 1),
  'dois 34"': monitors("ultrawide_plano", 34, 2),
} as const satisfies Readonly<Record<string, readonly SceneItem[]>>;
type MonitorSet = keyof typeof MONITOR_SETS;
const MONITOR_SET_NAMES = Object.keys(MONITOR_SETS) as MonitorSet[];

function sceneOn(desk: DeskModelId, itens: readonly SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens: [...itens] };
}

function assemble(desk: DeskModelId, ...itens: SceneItem[]): AssembledScene {
  return assembleScene(sceneOn(desk, itens), MANIFEST);
}

function drawnPc(assembled: AssembledScene): AssembledItem {
  const item = assembled.items.find((candidate) => candidate.slot === "pc");
  if (!item) throw new Error("o gabinete não foi desenhado");
  return item;
}

function modelBody(item: AssembledItem): ModelBody {
  if (item.body.kind !== "model") throw new Error(`${item.key} sem modelo`);
  return item.body;
}

function caseBox(item: AssembledItem): Box3D {
  const [box] = itemBoxes(item);
  if (!box) throw new Error("sem caixa");
  return box;
}

/** O gabinete inteiro (com o espelho, que não muda a caixa: a origem fica no meio da largura). */
const onFloor = (item: AssembledItem) => item.position[1] === 0;

function boxesCross(a: Box3D, b: Box3D): boolean {
  return [0, 1, 2].every(
    (axis) =>
      (a.min[axis] ?? 0) < (b.max[axis] ?? 0) - EPS && (b.min[axis] ?? 0) < (a.max[axis] ?? 0) - EPS,
  );
}

function boxInside(inner: Box3D, outer: Box3D): boolean {
  return [0, 1, 2].every(
    (axis) =>
      (inner.min[axis] ?? 0) >= (outer.min[axis] ?? 0) - EPS &&
      (inner.max[axis] ?? 0) <= (outer.max[axis] ?? 0) + EPS,
  );
}

/** Embaixo das travessas da frente (0,66 a 0,72 m), com folga: docs/MODELOS_3D.md confere até 0,64 m. */
const UNDER_CROSSBAR = 0.64;
/** O rodapé da parede de fundo vai até z = -0,308; docs/MODELOS_3D.md pede a traseira a 2 cm da parede. */
const WALL_CLEARANCE = 0.02;
/** Gaveteiro da `desk_120_drawers`, do chão até o tampo (docs/MODELOS_3D.md). */
const DRAWERS: Box3D = { min: [-0.555, 0, -0.27], max: [-0.155, DESK_TOP_Y, 0.23] };

/** Tudo o que está errado com o gabinete (e a GPU dele) numa cena montada sobre a mesa `desk`. */
function caseProblems(desk: DeskModelId, assembled: AssembledScene): string[] {
  const pc = drawnPc(assembled);
  const box = caseBox(pc);
  const problems = assembled.items
    .filter((item) => item !== pc)
    .filter((item) => itemBoxes(item).some((other) => boxesCross(box, other)))
    .map((item) => `atravessa ${item.key}`);
  if (onFloor(pc)) {
    const anchors = DESK_ANCHORS[desk];
    if (anchors.pcBesideX === null) {
      if (box.max[0] > anchors.rightLegInnerX - PC_LEG_GAP + EPS) problems.push("encosta na perna da direita");
    } else if (box.min[0] < anchors.pcBesideX + PC_LEG_GAP - EPS) {
      problems.push("encosta no gaveteiro da direita");
    }
    if (deskSolids(desk).some((solid) => boxesCross(box, solid))) problems.push("atravessa a mesa");
    if (box.min[2] < ROOM.backWallZ + WALL_CLEARANCE - EPS) problems.push("perto demais da parede de fundo");
    if (box.max[1] > UNDER_CROSSBAR + EPS) problems.push("bate na travessa");
    if (box.min[2] < mainTopRect(DESK_LAYOUTS[desk]).minZ - EPS) problems.push("passa da borda de trás do tampo");
  } else {
    const area = footprint(pc);
    const top = DESK_ANCHORS[desk].top;
    if (area.minX < top.minX - EPS || area.maxX > top.maxX + EPS || area.minZ < top.minZ - EPS || area.maxZ > top.maxZ + EPS) {
      problems.push("sai do tampo");
    }
  }
  if (desk === "desk_120_drawers" && boxesCross(box, DRAWERS)) problems.push("atravessa o gaveteiro");
  const [gpu] = modelBody(pc).attachments;
  const caseId = modelBody(pc).model.id as CaseModelId;
  if (gpu && sizeOf(gpu.body)[0] > CASE_MODELS[caseId].maxGpuLength + EPS) problems.push("GPU atravessa a frente");
  return problems;
}

describe("gabinetes da família em cada mesa: nada se cruza", () => {
  const mats = [null, "25x21", "90x40"] as const;

  it.each(DESK_MODEL_IDS)(
    "%s: cada modelo, com cada conjunto de monitores, tapete e cadeira, sem cruzar perna, parede, tampo, monitores ou mouse",
    (desk) => {
      const problems = CASE_MODEL_IDS.flatMap((id) =>
        MONITOR_SET_NAMES.flatMap((set) =>
          mats.flatMap((size) =>
            CHAIR_TYPES.flatMap((tipo) => {
              const assembled = assemble(
                desk,
                pcItem(id),
                ...MONITOR_SETS[set],
                KEYBOARD,
                MOUSE,
                ...(size ? [mat(size)] : []),
                chair(tipo),
              );
              return caseProblems(desk, assembled).map((problem) => `${id}, ${set}, ${size ?? "sem tapete"}, ${tipo}: ${problem}`);
            }),
          ),
        ),
      );
      expect(problems.slice(0, 10)).toEqual([]);
    },
  );
});

describe("gabinete no chão: x pelo tamanho, longe da perna", () => {
  /** Onde cada modelo fica no chão (x, no sistema do site); o resto da família fica no lugar do contrato. */
  const FLOOR_X: Readonly<Record<DeskModelId, Partial<Record<CaseModelId, number>> & { default: number }>> = {
    desk_120: { default: 0.4, case_panoramic: 0.375, case_full: 0.395 },
    desk_120_drawers: { default: 0.4, case_panoramic: 0.375, case_full: 0.395 },
    desk_140: { default: 0.48, case_panoramic: 0.475 },
    desk_160: { default: 0.58, case_panoramic: 0.575 },
    // Ao lado da mesa: a face de dentro fica sempre a 1 cm do gaveteiro (0,78), e o mais largo cresce para fora.
    desk_160_drawers: {
      default: 0.885,
      case_mid_glass: 0.89,
      case_panoramic: 0.92,
      case_compact: 0.87,
      case_mini: 0.88,
      case_full: 0.9,
    },
    desk_l: { default: 0.58, case_panoramic: 0.575 },
  };

  it.each(DESK_MODEL_IDS)("%s: cada modelo no x da tabela, no z do contrato", (desk) => {
    const anchors = DESK_ANCHORS[desk];
    for (const id of CASE_MODEL_IDS) {
      const pc = drawnPc(assemble(desk, pcItem(id), ...MONITOR_SETS['dois 27"']));
      const expectedX = FLOOR_X[desk][id] ?? FLOOR_X[desk].default;
      expect(pc.position[0], id).toBeCloseTo(expectedX, 9);
      expect([pc.position[1], pc.position[2]], id).toEqual([0, anchors.pcFloor.position[2]]);
      // A fórmula: o lugar do contrato, ou a face interna da perna menos a folga e meia largura;
      // ao lado da mesa, a face de fora do gaveteiro mais a folga e meia largura.
      const half = CASE_MODELS[id].width / 2;
      const formula =
        anchors.pcBesideX === null
          ? Math.min(anchors.pcFloor.position[0], anchors.rightLegInnerX - PC_LEG_GAP - half)
          : anchors.pcBesideX + PC_LEG_GAP + half;
      expect(pc.position[0], id).toBeCloseTo(formula, 9);
    }
  });

  it("o panorâmico, mais largo que o espaço do contrato, anda para a esquerda: 0,375, 0,475 e 0,575; ao lado da mesa, para fora (0,92)", () => {
    const xs = DESK_MODEL_IDS.map((desk) => drawnPc(assemble(desk, pcItem("case_panoramic"), ...MONITOR_SETS['dois 27"'])).position[0]);
    expect(xs).toEqual([0.375, 0.375, 0.475, 0.575, 0.92, 0.575]);
  });

  it("os modelos que cabem no lugar do contrato apontam o mesmo encaixe da mesa (o pc_case_mid nunca muda)", () => {
    for (const desk of DESK_MODEL_IDS) {
      const anchors = DESK_ANCHORS[desk];
      // Ao lado da mesa, só os da largura do pc_case_mid ficam no lugar do contrato: a face de dentro é fixa.
      const same = anchors.pcBesideX === null ? (["case_compact", "case_mini"] as const) : [];
      for (const id of ["pc_case_mid", "case_mid_mesh", ...same] as const) {
        const assembled = assemble(desk, pcItem(id), ...MONITOR_SETS['dois 27"']);
        expect(assembled.slotAnchors.pc, `${desk} ${id}`).toBe(anchors.pcFloor);
      }
    }
  });

  it("o case_full no chão: a traseira na borda de trás do tampo, a 2 cm da parede de fundo", () => {
    for (const desk of DESK_MODEL_IDS) {
      const box = caseBox(drawnPc(assemble(desk, pcItem("case_full"), ...MONITOR_SETS['dois 27"'])));
      expect(box.min[2], desk).toBeGreaterThanOrEqual(ROOM.backWallZ + WALL_CLEARANCE - EPS);
      expect(box.max[1], desk).toBeCloseTo(0.58, 9);
    }
  });
});

describe("gabinete sobre a mesa: só se couber inteiro no tampo", () => {
  /** Os modelos que descem para o chão, por mesa e conjunto de monitores (dois monitores: todos). */
  const ALL = [...CASE_MODEL_IDS];
  const TO_FLOOR: Readonly<Record<DeskModelId, Readonly<Record<MonitorSet, readonly CaseModelId[]>>>> = {
    desk_120: {
      "sem monitor": ["case_panoramic"],
      'um 27"': ["case_panoramic"],
      'um 34"': ALL,
      'dois 27"': ALL,
      'dois 34"': ALL,
    },
    desk_120_drawers: {
      "sem monitor": ["case_panoramic"],
      'um 27"': ["case_panoramic"],
      'um 34"': ALL,
      'dois 27"': ALL,
      'dois 34"': ALL,
    },
    desk_140: { "sem monitor": [], 'um 27"': [], 'um 34"': ["case_panoramic"], 'dois 27"': ALL, 'dois 34"': ALL },
    desk_160: { "sem monitor": [], 'um 27"': [], 'um 34"': [], 'dois 27"': ALL, 'dois 34"': ALL },
    desk_160_drawers: { "sem monitor": [], 'um 27"': [], 'um 34"': [], 'dois 27"': ALL, 'dois 34"': ALL },
    desk_l: { "sem monitor": [], 'um 27"': [], 'um 34"': ["case_panoramic"], 'dois 27"': ALL, 'dois 34"': ALL },
  };

  it.each(DESK_MODEL_IDS)("%s: na mesa ou no chão, como na tabela", (desk) => {
    for (const set of MONITOR_SET_NAMES) {
      const floor = CASE_MODEL_IDS.filter((id) => onFloor(drawnPc(assemble(desk, pcItem(id), ...MONITOR_SETS[set]))));
      expect(floor, set).toEqual(TO_FLOOR[desk][set]);
    }
  });

  it.each(DESK_MODEL_IDS)("%s: o que fica na mesa fica no socket_pc, dentro do tampo", (desk) => {
    const anchors = DESK_ANCHORS[desk];
    for (const id of CASE_MODEL_IDS) {
      const assembled = assemble(desk, pcItem(id));
      const pc = drawnPc(assembled);
      if (onFloor(pc)) continue;
      expect(assembled.slotAnchors.pc, id).toBe(anchors.pc);
      const area = footprint(pc);
      expect(area.minX >= anchors.top.minX - EPS && area.maxX <= anchors.top.maxX + EPS, id).toBe(true);
      expect(area.minZ >= anchors.top.minZ - EPS && area.maxZ <= anchors.top.maxZ + EPS, id).toBe(true);
    }
  });

  it("o case_full na desk_120 encosta a traseira na borda de trás do tampo (0,50 m de fundo) e cabe", () => {
    const area = footprint(drawnPc(assemble("desk_120", pcItem("case_full"))));
    expect(area.minZ).toBeCloseTo(-0.3, 9);
    expect(area.maxZ).toBeCloseTo(0.2, 9);
  });

  it("o panorâmico na desk_120 cobriria o lugar do mouse: desce, com ou sem mouse na cena", () => {
    const mouse = DESK_ANCHORS.desk_120.mouse.position;
    const left = 0.45 - 0.28 / 2;
    expect(left).toBeLessThan(mouse[0] + 0.065 / 2 + PC_MOUSE_GAP);
    for (const itens of [[], [KEYBOARD, MOUSE]]) {
      const assembled = assemble("desk_120", pcItem("case_panoramic"), ...itens);
      expect(onFloor(drawnPc(assembled))).toBe(true);
      // No socket_pc, o panorâmico cobriria o mouse desenhado.
      const drawnMouse = assembled.items.find((item) => item.slot === "mouse");
      const atSocket = { minX: left, maxX: 0.45 + 0.28 / 2, minZ: -0.05 - 0.43 / 2, maxZ: -0.05 + 0.43 / 2 };
      if (drawnMouse) expect(overlaps(atSocket, footprint(drawnMouse))).toBe(true);
    }
    expect(onFloor(drawnPc(assemble("desk_140", pcItem("case_panoramic"))))).toBe(false);
  });

  it("o compacto, mais estreito, fica na mesa ao lado de um ultrawide plano de 29\" em que os outros descem", () => {
    const ultrawide = monitors("ultrawide_plano", 29, 1);
    expect(onFloor(drawnPc(assemble("desk_120", pcItem("case_compact"), ...ultrawide)))).toBe(false);
    for (const id of CASE_MODEL_IDS.filter((candidate) => candidate !== "case_compact")) {
      expect(onFloor(drawnPc(assemble("desk_120", pcItem(id), ...ultrawide))), id).toBe(true);
    }
    const full = drawnPc(assemble("desk_120", pcItem("case_full"), ...ultrawide));
    expect(full.position[0]).toBeCloseTo(0.395, 9);
  });

  it("sem gabinete na cena, o marcador do PC usa o pc_case_mid", () => {
    for (const desk of DESK_MODEL_IDS) {
      expect(assemble(desk).slotAnchors.pc).toBe(DESK_ANCHORS[desk].pc);
      expect(assemble(desk, ...MONITOR_SETS['dois 27"']).slotAnchors.pc).toBe(DESK_ANCHORS[desk].pcFloor);
    }
  });
});

describe("GPU que cabe no gabinete", () => {
  function gpuLength(id: CaseModelId, ventoinhas: 2 | 3): number {
    const assembled = assemble("desk_120", pcItem(id, { placa_de_video: { ventoinhas } }));
    const [attachment] = modelBody(drawnPc(assembled)).attachments;
    if (!attachment) throw new Error("sem GPU");
    return sizeOf(attachment.body)[0];
  }

  it("a GPU de 2 e a de 3 ventoinhas (0,30 m) cabem em todos os modelos, como vieram", () => {
    for (const id of CASE_MODEL_IDS) {
      expect(CASE_MODELS[id].maxGpuLength, id).toBeGreaterThanOrEqual(0.3);
      expect(gpuLength(id, 2), id).toBeCloseTo(0.3, 9);
      expect(gpuLength(id, 3), id).toBeCloseTo(0.3, 9);
    }
  });

  it("a GPU é do modelo das ventoinhas escolhidas", () => {
    for (const ventoinhas of [2, 3] as const) {
      const [attachment] = modelBody(drawnPc(assemble("desk_120", pcItem("case_mid_glass", { placa_de_video: { ventoinhas } })))).attachments;
      expect(attachment?.body.kind === "model" ? attachment.body.model.id : null).toBe(`gpu_${ventoinhas}fan`);
    }
  });
});

describe("partes dos gabinetes na cena", () => {
  function partsOf(id: CaseModelId, fields: Partial<Omit<PcItem, "slot">> = {}) {
    return modelBody(drawnPc(assemble("desk_120", pcItem(id, fields)))).parts;
  }

  it("as ventoinhas escolhidas aparecem, as outras somem, e a lateral fechada troca o vidro pela tampa", () => {
    const fans = { part_fan_1: true, part_fan_2: true, part_fan_3: false };
    expect(partsOf("case_mid_glass", { ventoinhas: 2 })).toEqual({
      ...fans,
      part_glass_panel: true,
      part_side_panel: false,
    });
    expect(partsOf("case_full", { ventoinhas: 2, lateral: "fechada" })).toEqual({
      ...fans,
      part_glass_panel: false,
      part_side_panel: true,
    });
  });

  it("sem escolha, as 3 ventoinhas e a lateral de vidro", () => {
    expect(partsOf("case_panoramic")).toEqual({
      part_fan_1: true,
      part_fan_2: true,
      part_fan_3: true,
      part_glass_panel: true,
      part_side_panel: false,
    });
  });

  it("a frente de madeira aparece só no estilo madeira", () => {
    expect(partsOf("case_mid_mesh", { estilo: "madeira" }).part_front_wood).toBe(true);
    expect(partsOf("case_mid_mesh").part_front_wood).toBe(false);
  });

  it("o modelo sem ventoinhas não recebe as partes delas", () => {
    expect(partsOf("pc_case_mid")).toEqual({ part_glass_panel: true, part_side_panel: false });
  });
});

describe("marcador e card com a caixa do modelo escolhido", () => {
  it.each(DESK_MODEL_IDS)("%s: o case_full no chão entra inteiro no enquadramento do card", (desk) => {
    const assembled = assemble(desk, pcItem("case_full"), ...MONITOR_SETS['dois 27"']);
    const box = caseBox(drawnPc(assembled));
    expect(box.max[1]).toBeCloseTo(0.58, 9);
    expect(framingBoxes(assembled.items, desk).some((frame) => boxInside(box, frame))).toBe(true);
  });

  it.each(DESK_MODEL_IDS)("%s: o marcador do PC aponta o case_full e o rótulo fica acima dele", (desk) => {
    for (const set of ["sem monitor", 'dois 27"'] as const) {
      const assembled = assemble(desk, pcItem("case_full"), ...MONITOR_SETS[set]);
      const pc = drawnPc(assembled);
      const marker = buildSlotMarkers(assembled).find((entry) => entry.groupId === "pc");
      expect(marker?.placement.position, set).toEqual(pc.position);
      expect(marker?.ownBoxes, set).toEqual([caseBox(pc)]);
      expect(marker?.labelPosition[1] ?? 0, set).toBeGreaterThan(caseBox(pc).max[1]);
    }
  });
});
