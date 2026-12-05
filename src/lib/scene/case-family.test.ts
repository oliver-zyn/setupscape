import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildSlotMarkers, itemBoxes, type Box3D } from "@/components/scene/markers";
import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { CATALOG_DIR, MANUAL_FILE } from "@/lib/catalog/files";
import { CatalogFileSchema } from "@/lib/catalog/product";
import { CASE_MODEL_IDS, CASE_MODELS, type CaseModelId } from "@/lib/models/case-models";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { DESK_ANCHORS, ROOM } from "./anchors";
import { assembleScene, sizeOf, type AssembledItem, type AssembledScene, type ModelBody } from "./assembly";
import { PC_LEG_GAP, PC_MOUSE_GAP } from "./assembly-pc";
import { footprint, overlaps } from "./assembly-peripherals";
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

const MANUAL = new Map(
  CatalogFileSchema.parse(JSON.parse(readFileSync(path.join(ROOT, CATALOG_DIR, MANUAL_FILE), "utf8")))
    .produtos.map((item) => [item.id, toPublicProduct(item)]),
);

function manual(id: string): PublicProduct {
  const found = MANUAL.get(id);
  if (!found) throw new Error(`${id} fora do manual.json`);
  return found;
}

function product(
  id: string,
  categoria: CategoryId,
  modelo_3d_id: string | null,
  params_3d: PublicProduct["params_3d"] = {},
): PublicProduct {
  return { id, categoria, nome: id, marca: "Marca", specs: {}, modelo_3d_id, params_3d };
}

/** Um gabinete de cada modelo da família, como a T96 vai apontar o catálogo. */
const caseOf = (id: CaseModelId) => `gabinete-${id}`;
const CASES = CASE_MODEL_IDS.map((id) => product(caseOf(id), "pc_case", id, { partes: { part_glass_panel: true } }));

/** GPU de 0,36 m (escala 1,2 sobre a GPU-base de 0,30 m). */
const GPU_36 = product("gpu-36", "gpu", "gpu_3fan", { escala: { x: 1.2 } });
const PRODUCTS = [
  ...CASES,
  GPU_36,
  product("gpu-base", "gpu", "gpu_2fan"),
  product("gpu-38", "gpu", "gpu_3fan", { escala: { x: 1.28 } }),
  product("gpu-caixa", "gpu", null, { escala: { x: 1.2 } }),
  product("monitor-27", "monitor", "monitor_27_flat"),
  product("monitor-34", "monitor", "monitor_ultrawide_flat"),
  product("monitor-27-largo", "monitor", "monitor_27_flat", { escala: { x: 1.06, y: 1.06 } }),
  product("teclado", "keyboard", "keyboard_full"),
  product("mouse", "mouse", "mouse_basic"),
  product("cadeira-gamer", "chair", "chair_gaming"),
  product("cadeira-ergo", "chair", "chair_ergonomic"),
  manual("mousepad-25x21-preto"),
  manual("desk-mat-90x40-preto"),
];
const BY_ID = new Map(PRODUCTS.map((item) => [item.id, item]));
const lookup = (id: string) => BY_ID.get(id);

const pcItem = (produto_id: string, gpu = GPU_36.id): SceneItem => ({ slot: "pc", produto_id, config: { gpu } });
const monitors = (produto_id: string, count: number): SceneItem[] =>
  Array.from({ length: count }, () => ({ slot: "monitor", produto_id, orientacao: "paisagem" }));
const slotItem = (slot: "teclado" | "mouse" | "tapete" | "cadeira", produto_id: string): SceneItem => ({
  slot,
  produto_id,
});

const MONITOR_SETS = {
  "sem monitor": [],
  'um 27"': monitors("monitor-27", 1),
  'dois 27"': monitors("monitor-27", 2),
  'um 34"': monitors("monitor-34", 1),
  'dois 34"': monitors("monitor-34", 2),
} as const satisfies Readonly<Record<string, readonly SceneItem[]>>;
type MonitorSet = keyof typeof MONITOR_SETS;
const MONITOR_SET_NAMES = Object.keys(MONITOR_SETS) as MonitorSet[];

function sceneOn(desk: DeskModelId, itens: readonly SceneItem[]): Scene {
  const empty = createEmptyScene();
  return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens: [...itens] };
}

function assemble(desk: DeskModelId, ...itens: SceneItem[]): AssembledScene {
  return assembleScene(sceneOn(desk, itens), lookup, MANIFEST);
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

/** Embaixo das travessas da frente (0,66 a 0,72 m), com folga: o STYLE_KIT confere até 0,64 m. */
const UNDER_CROSSBAR = 0.64;
/** O rodapé da parede de fundo vai até z = -0,308; o STYLE_KIT pede a traseira a 2 cm da parede. */
const WALL_CLEARANCE = 0.02;
/** Gaveteiro da `desk_120_drawers`, do chão até o tampo (STYLE_KIT). */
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
    if (box.max[0] > anchors.rightLegInnerX - PC_LEG_GAP + EPS) problems.push("encosta na perna da direita");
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
  const mats = [null, "mousepad-25x21-preto", "desk-mat-90x40-preto"];
  const chairs = ["cadeira-gamer", "cadeira-ergo"];

  it.each(DESK_MODEL_IDS)(
    "%s: cada modelo, com cada conjunto de monitores, tapete e cadeira, sem cruzar perna, parede, tampo, monitores ou mouse",
    (desk) => {
      const problems = CASE_MODEL_IDS.flatMap((id) =>
        MONITOR_SET_NAMES.flatMap((set) =>
          mats.flatMap((mat) =>
            chairs.flatMap((chair) => {
              const assembled = assemble(
                desk,
                pcItem(caseOf(id)),
                ...MONITOR_SETS[set],
                slotItem("teclado", "teclado"),
                slotItem("mouse", "mouse"),
                ...(mat ? [slotItem("tapete", mat)] : []),
                slotItem("cadeira", chair),
              );
              return caseProblems(desk, assembled).map((problem) => `${id}, ${set}, ${mat ?? "sem tapete"}, ${chair}: ${problem}`);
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
    desk_l: { default: 0.58, case_panoramic: 0.575 },
  };

  it.each(DESK_MODEL_IDS)("%s: cada modelo no x da tabela, no z do contrato", (desk) => {
    const anchors = DESK_ANCHORS[desk];
    for (const id of CASE_MODEL_IDS) {
      const pc = drawnPc(assemble(desk, pcItem(caseOf(id)), ...MONITOR_SETS['dois 27"']));
      const expectedX = FLOOR_X[desk][id] ?? FLOOR_X[desk].default;
      expect(pc.position[0], id).toBeCloseTo(expectedX, 9);
      expect([pc.position[1], pc.position[2]], id).toEqual([0, anchors.pcFloor.position[2]]);
      // A fórmula: o lugar do contrato, ou a face interna da perna menos a folga e meia largura.
      const formula = Math.min(anchors.pcFloor.position[0], anchors.rightLegInnerX - PC_LEG_GAP - CASE_MODELS[id].width / 2);
      expect(pc.position[0], id).toBeCloseTo(formula, 9);
    }
  });

  it("o panorâmico, mais largo que o espaço do contrato, anda para a esquerda: 0,375, 0,475 e 0,575", () => {
    const xs = DESK_MODEL_IDS.map((desk) => drawnPc(assemble(desk, pcItem(caseOf("case_panoramic")), ...MONITOR_SETS['dois 27"'])).position[0]);
    expect(xs).toEqual([0.375, 0.375, 0.475, 0.575, 0.575]);
  });

  it("os modelos que cabem no lugar do contrato apontam o mesmo encaixe da mesa (o pc_case_mid nunca muda)", () => {
    for (const desk of DESK_MODEL_IDS) {
      const anchors = DESK_ANCHORS[desk];
      for (const id of ["pc_case_mid", "case_mid_mesh", "case_compact", "case_mini"] as const) {
        const assembled = assemble(desk, pcItem(caseOf(id)), ...MONITOR_SETS['dois 27"']);
        expect(assembled.slotAnchors.pc, `${desk} ${id}`).toBe(anchors.pcFloor);
      }
    }
  });

  it("o case_full no chão: a traseira na borda de trás do tampo, a 2 cm da parede de fundo", () => {
    for (const desk of DESK_MODEL_IDS) {
      const box = caseBox(drawnPc(assemble(desk, pcItem(caseOf("case_full")), ...MONITOR_SETS['dois 27"'])));
      expect(box.min[2], desk).toBeGreaterThanOrEqual(ROOM.backWallZ + WALL_CLEARANCE - EPS);
      expect(box.max[1], desk).toBeCloseTo(0.58, 9);
    }
  });

  it("um gabinete mais fundo que a borda de trás do tampo anda para a frente no chão", () => {
    const deep = product("gabinete-fundo", "pc_case", "case_full", { escala: { z: 1.1 } });
    const assembled = assembleScene(
      sceneOn("desk_120", [pcItem(deep.id), ...MONITOR_SETS['dois 27"']]),
      (id) => (id === deep.id ? deep : lookup(id)),
      MANIFEST,
    );
    const box = caseBox(drawnPc(assembled));
    expect(box.min[2]).toBeCloseTo(-0.3, 9);
    expect(drawnPc(assembled).position[2]).toBeCloseTo(-0.3 + (0.5 * 1.1) / 2, 9);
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
    desk_l: { "sem monitor": [], 'um 27"': [], 'um 34"': ["case_panoramic"], 'dois 27"': ALL, 'dois 34"': ALL },
  };

  it.each(DESK_MODEL_IDS)("%s: na mesa ou no chão, como na tabela", (desk) => {
    for (const set of MONITOR_SET_NAMES) {
      const floor = CASE_MODEL_IDS.filter((id) => onFloor(drawnPc(assemble(desk, pcItem(caseOf(id)), ...MONITOR_SETS[set]))));
      expect(floor, set).toEqual(TO_FLOOR[desk][set]);
    }
  });

  it.each(DESK_MODEL_IDS)("%s: o que fica na mesa fica no socket_pc, dentro do tampo", (desk) => {
    const anchors = DESK_ANCHORS[desk];
    for (const id of CASE_MODEL_IDS) {
      const assembled = assemble(desk, pcItem(caseOf(id)));
      const pc = drawnPc(assembled);
      if (onFloor(pc)) continue;
      expect(assembled.slotAnchors.pc, id).toBe(anchors.pc);
      const area = footprint(pc);
      expect(area.minX >= anchors.top.minX - EPS && area.maxX <= anchors.top.maxX + EPS, id).toBe(true);
      expect(area.minZ >= anchors.top.minZ - EPS && area.maxZ <= anchors.top.maxZ + EPS, id).toBe(true);
    }
  });

  it("o case_full na desk_120 encosta a traseira na borda de trás do tampo (0,50 m de fundo) e cabe", () => {
    const area = footprint(drawnPc(assemble("desk_120", pcItem(caseOf("case_full")))));
    expect(area.minZ).toBeCloseTo(-0.3, 9);
    expect(area.maxZ).toBeCloseTo(0.2, 9);
  });

  it("o panorâmico na desk_120 cobriria o lugar do mouse: desce, com ou sem mouse na cena", () => {
    const mouse = DESK_ANCHORS.desk_120.mouse.position;
    const left = 0.45 - 0.28 / 2;
    expect(left).toBeLessThan(mouse[0] + 0.065 / 2 + PC_MOUSE_GAP);
    for (const itens of [[], [slotItem("teclado", "teclado"), slotItem("mouse", "mouse")]]) {
      const assembled = assemble("desk_120", pcItem(caseOf("case_panoramic")), ...itens);
      expect(onFloor(drawnPc(assembled))).toBe(true);
      // No socket_pc, o panorâmico cobriria o mouse desenhado.
      const drawnMouse = assembled.items.find((item) => item.slot === "mouse");
      const atSocket = { minX: left, maxX: 0.45 + 0.28 / 2, minZ: -0.05 - 0.43 / 2, maxZ: -0.05 + 0.43 / 2 };
      if (drawnMouse) expect(overlaps(atSocket, footprint(drawnMouse))).toBe(true);
    }
    expect(onFloor(drawnPc(assemble("desk_140", pcItem(caseOf("case_panoramic")))))).toBe(false);
  });

  it("o case_full, mais largo, desce ao lado de um monitor em que o pc_case_mid ainda cabe", () => {
    const wide = monitors("monitor-27-largo", 1);
    expect(onFloor(drawnPc(assemble("desk_120", pcItem(caseOf("pc_case_mid")), ...wide)))).toBe(false);
    const full = drawnPc(assemble("desk_120", pcItem(caseOf("case_full")), ...wide));
    expect(onFloor(full)).toBe(true);
    expect(full.position[0]).toBeCloseTo(0.395, 9);
  });

  it("o case_full mais fundo (escala z 1,1, 0,55 m) passaria da borda de trás: desce para o chão, mesmo sem monitor", () => {
    const deep = product("gabinete-fundo", "pc_case", "case_full", { escala: { z: 1.1 } });
    for (const desk of DESK_MODEL_IDS) {
      const assembled = assembleScene(
        sceneOn(desk, [pcItem(deep.id)]),
        (id) => (id === deep.id ? deep : lookup(id)),
        MANIFEST,
      );
      expect(onFloor(drawnPc(assembled)), desk).toBe(true);
      expect(caseBox(drawnPc(assembled)).min[2], desk).toBeCloseTo(DESK_ANCHORS[desk].top.minZ, 9);
    }
  });

  it("sem gabinete na cena, o marcador do PC usa o pc_case_mid", () => {
    for (const desk of DESK_MODEL_IDS) {
      expect(assemble(desk).slotAnchors.pc).toBe(DESK_ANCHORS[desk].pc);
      expect(assemble(desk, ...MONITOR_SETS['dois 27"']).slotAnchors.pc).toBe(DESK_ANCHORS[desk].pcFloor);
    }
  });
});

describe("GPU que cabe no gabinete", () => {
  function gpuLength(caseId: string, gpu: string, caseProduct?: PublicProduct): number {
    const assembled = assembleScene(
      sceneOn("desk_120", [pcItem(caseProduct?.id ?? caseId, gpu)]),
      (id) => (caseProduct && id === caseProduct.id ? caseProduct : lookup(id)),
      MANIFEST,
    );
    const [attachment] = modelBody(drawnPc(assembled)).attachments;
    if (!attachment) throw new Error("sem GPU");
    return sizeOf(attachment.body)[0];
  }

  it("uma GPU de 0,36 m fica com 0,31 m no compacto e com 0,35 m no micro-ATX", () => {
    expect(gpuLength(caseOf("case_compact"), GPU_36.id)).toBeCloseTo(0.31, 9);
    expect(gpuLength(caseOf("case_mini"), GPU_36.id)).toBeCloseTo(0.35, 9);
  });

  it("nos gabinetes em que cabe, a GPU de 0,36 m fica como veio", () => {
    for (const id of ["pc_case_mid", "case_mid_mesh", "case_mid_glass", "case_panoramic", "case_full"] as const) {
      expect(gpuLength(caseOf(id), GPU_36.id), id).toBeCloseTo(0.36, 9);
    }
  });

  it("a GPU mais comprida do catálogo (0,384 m) vai até o máximo de cada modelo", () => {
    for (const id of CASE_MODEL_IDS) {
      expect(gpuLength(caseOf(id), "gpu-38"), id).toBeCloseTo(Math.min(0.384, CASE_MODELS[id].maxGpuLength), 9);
    }
  });

  it("a GPU-base de 0,30 m cabe em todos, com os parâmetros do catálogo", () => {
    for (const id of CASE_MODEL_IDS) {
      expect(gpuLength(caseOf(id), "gpu-base"), id).toBeCloseTo(0.3, 9);
    }
  });

  it("a caixa da GPU sem modelo também é limitada", () => {
    expect(gpuLength(caseOf("case_compact"), "gpu-caixa")).toBeCloseTo(0.31, 9);
  });

  it("o gabinete com escala em z aceita a GPU na mesma proporção", () => {
    const longer = product("compacto-fundo", "pc_case", "case_compact", { escala: { z: 1.1 } });
    expect(gpuLength(longer.id, GPU_36.id, longer)).toBeCloseTo(0.31 * 1.1, 9);
  });
});

describe("partes dos gabinetes novos na cena", () => {
  function partsOf(params: PublicProduct["params_3d"], modelId: CaseModelId) {
    const item = product("gabinete-partes", "pc_case", modelId, params);
    const assembled = assembleScene(
      sceneOn("desk_120", [pcItem(item.id)]),
      (id) => (id === item.id ? item : lookup(id)),
      MANIFEST,
    );
    return modelBody(drawnPc(assembled)).parts;
  }

  it("as ventoinhas seguem o catálogo, e o vidro forçado não apaga as outras partes", () => {
    const fans = { part_fan_1: true, part_fan_2: true, part_fan_3: false };
    expect(partsOf({ partes: { ...fans, part_glass_panel: true } }, "case_mid_glass")).toEqual({
      ...fans,
      part_glass_panel: true,
      part_side_panel: false,
    });
    expect(partsOf({ partes: { ...fans, part_glass_panel: false } }, "case_full")).toEqual({
      ...fans,
      part_glass_panel: false,
      part_side_panel: true,
    });
  });

  it("a frente de madeira aparece só quando o catálogo pede", () => {
    expect(partsOf({ partes: { part_front_wood: true } }, "case_mid_mesh").part_front_wood).toBe(true);
    expect(partsOf({ partes: { part_front_wood: false } }, "case_mid_mesh").part_front_wood).toBe(false);
  });

  it("parte de outro modelo não entra (o pc_case_mid ignora as ventoinhas)", () => {
    expect(partsOf({ partes: { part_fan_1: false, part_front_wood: true } }, "pc_case_mid")).toEqual({
      part_glass_panel: true,
      part_side_panel: false,
    });
  });
});

describe("marcador e card com a caixa do modelo escolhido", () => {
  it.each(DESK_MODEL_IDS)("%s: o case_full no chão entra inteiro no enquadramento do card", (desk) => {
    const assembled = assemble(desk, pcItem(caseOf("case_full")), ...MONITOR_SETS['dois 27"']);
    const box = caseBox(drawnPc(assembled));
    expect(box.max[1]).toBeCloseTo(0.58, 9);
    expect(framingBoxes(assembled.items, desk).some((frame) => boxInside(box, frame))).toBe(true);
  });

  it.each(DESK_MODEL_IDS)("%s: o marcador do PC aponta o case_full e o rótulo fica acima dele", (desk) => {
    for (const set of ["sem monitor", 'dois 27"'] as const) {
      const assembled = assemble(desk, pcItem(caseOf("case_full")), ...MONITOR_SETS[set]);
      const pc = drawnPc(assembled);
      const marker = buildSlotMarkers(assembled).find((entry) => entry.groupId === "pc");
      expect(marker?.placement.position, set).toEqual(pc.position);
      expect(marker?.ownBoxes, set).toEqual([caseBox(pc)]);
      expect(marker?.labelPosition[1] ?? 0, set).toBeGreaterThan(caseBox(pc).max[1]);
    }
  });
});
