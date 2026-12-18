import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelEntry, type ModelManifest } from "@/lib/models/manifest";
import { CATEGORIES, type CategoryId } from "@/lib/pieces/categories";
import {
  CASE_SIZES,
  CASE_STYLES,
  CHAIR_DEFAULT_COLOR,
  CHAIR_TYPES,
  EXTRA_TYPE_INFO,
  EXTRA_TYPES,
  MONITOR_FORMATS,
  MONITOR_SIZES,
  type CaseSize,
  type CaseStyle,
  type ExtraType,
} from "@/lib/pieces/options";
import { KEYBOARD_FORMATS } from "@/lib/models/keyboard-layouts";
import { DESK_ANCHORS, ROOM, type Vec3 } from "./anchors";
import {
  assembleScene,
  DESK_EXTRA_GAP,
  GPU_ROTATION_Y,
  GPU_SOCKET,
  KEYBOARD_MOUSE_GAP,
  MONITOR_ARM_KEY,
  MONITOR_GAP,
  PC_MONITOR_GAP,
  SECOND_MONITOR_TURN,
  sizeOf,
  type AssembledItem,
  type AssembledScene,
  type BoxBody,
  type ItemBody,
  type ModelBody,
} from "./assembly";
import { PC_LEG_GAP } from "./assembly-pc";
import { DESK_LAYOUTS, DESK_MODEL_IDS, DESK_TOP_Y, type DeskModelId } from "./desks";
import { itemBox as itemBoxOf } from "./framing-subject";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";
import { itemBoxes } from "@/components/scene/markers";
import { axisSolid, monitorSolids, solidCorners, solidsCross, standSolid } from "@/test/monitor-solids";

function loadRealManifest(): ModelManifest {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.manifest;
}

const REAL_MANIFEST = loadRealManifest();

function realModel(id: string): ModelEntry {
  const found = REAL_MANIFEST.models.find((entry) => entry.id === id);
  if (!found) {
    throw new Error(`modelo ${id} fora do public/models/manifest.json`);
  }
  return found;
}

/** O manifesto real sem os modelos pedidos (a peça vira a caixa da categoria). */
function without(...ids: string[]): ModelManifest {
  return { ...REAL_MANIFEST, models: REAL_MANIFEST.models.filter((entry) => !ids.includes(entry.id)) };
}

/** O manifesto real com um modelo trocado. */
function withModel(id: string, change: (entry: ModelEntry) => ModelEntry): ModelManifest {
  return { ...REAL_MANIFEST, models: REAL_MANIFEST.models.map((entry) => (entry.id === id ? change(entry) : entry)) };
}

function sceneWith(...itens: SceneItem[]): Scene {
  return { ...createEmptyScene(), itens };
}

function assemble(scene: Scene, manifest: ModelManifest | null = REAL_MANIFEST): AssembledScene {
  return assembleScene(scene, manifest);
}

function itemByKey(assembled: AssembledScene, key: string): AssembledItem {
  const found = assembled.items.find((item) => item.key === key);
  if (!found) {
    throw new Error(`sem item ${key}; há ${assembled.items.map((item) => item.key).join(", ")}`);
  }
  return found;
}

function asModel(body: ItemBody): ModelBody {
  if (body.kind !== "model") {
    throw new Error("esperava um modelo, veio uma caixa");
  }
  return body;
}

function asBox(body: ItemBody): BoxBody {
  if (body.kind !== "box") {
    throw new Error(`esperava uma caixa, veio o modelo ${body.model.id}`);
  }
  return body;
}

function expectPosition(actual: Vec3, expected: Vec3) {
  actual.forEach((value, axis) => {
    expect(value).toBeCloseTo(expected[axis] ?? Number.NaN, 6);
  });
}

type PcItem = Extract<SceneItem, { slot: "pc" }>;
type MonitorItem = Extract<SceneItem, { slot: "monitor" }>;

const pc = (fields: Partial<PcItem> = {}): PcItem => ({ slot: "pc", tamanho: "medio", ...fields });
const M24: MonitorItem = { slot: "monitor", formato: "plano", tamanho: 24, orientacao: "paisagem" };
const M27: MonitorItem = { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" };
const M32: MonitorItem = { slot: "monitor", formato: "plano", tamanho: 32, orientacao: "paisagem" };
const M34: MonitorItem = { slot: "monitor", formato: "ultrawide_plano", tamanho: 34, orientacao: "paisagem" };
/**
 * A quina da frente de dentro do segundo monitor (x, z): o canto do painel
 * em torno do qual ele gira, a partir da origem dele e da frente da tela na
 * borda (`front`), sem o modelo (vale também para a caixa).
 */
function innerCornerOf({ position: [x, , z] }: AssembledItem, width: number, front: number): [number, number] {
  const [cos, sin] = [Math.cos(SECOND_MONITOR_TURN), Math.sin(SECOND_MONITOR_TURN)];
  return [x - (width / 2) * cos - front * sin, z - (width / 2) * sin + front * cos];
}

/** O ponto mais à direita da base do pé do monitor (girada com ele). */
function standRight(item: AssembledItem): number {
  const stand = standSolid(item);
  if (!stand) throw new Error("monitor sem o modelo da família");
  return Math.max(...solidCorners(stand).map(([x]) => x));
}

/** Um monitor, ou dois iguais lado a lado. */
const monitor = (item: MonitorItem, quantidade: 1 | 2 = 1): SceneItem[] =>
  Array.from({ length: quantidade }, () => ({ ...item }));
const KEYBOARD: SceneItem = { slot: "teclado", formato: "full" };
const MOUSE: SceneItem = { slot: "mouse" };
const CHAIR: SceneItem = { slot: "cadeira", tipo: "gamer" };
const extra = (tipo: ExtraType, fields: Partial<Extract<SceneItem, { slot: "extra" }>> = {}): SceneItem => ({
  slot: "extra",
  tipo,
  ...fields,
});

describe("assembleScene: cena vazia", () => {
  it("não desenha nada numa cena vazia", () => {
    const assembled = assemble(createEmptyScene());
    expect(assembled.items).toEqual([]);
    expect(assembled.usedExtraSurfaces.size).toBe(0);
    expect(assembled.monitorTop).toBeNull();
    expect(assembled.pcTop).toBeNull();
  });
});

describe("assembleScene: modelo ou caixa genérica", () => {
  it("usa o modelo do manifesto com a cor, a escala e as partes da peça", () => {
    const body = asModel(itemByKey(assemble(sceneWith({ ...M32, cor: "#ffffff" })), "monitor-0").body);
    expect(body.model).toBe(realModel("monitor_27_flat"));
    expect(body.color).toBe("#ffffff");
    expect(body.scale).toEqual([1.19, 1.19, 1]);
    expect(body.parts).toEqual({ part_stand: true });
    expect(body.attachments).toEqual([]);
  });

  it("sem manifesto (os modelos ainda carregando), desenha tudo em caixas na cor da categoria", () => {
    const scene = sceneWith(
      pc({ placa_de_video: { ventoinhas: 3 }, cor: "#abcdef" }),
      M27,
      KEYBOARD,
      MOUSE,
      { slot: "cadeira", tipo: "gamer", cor: "#abcdef" },
      extra("luminaria"),
      extra("planta"),
      extra("poster"),
    );
    const assembled = assemble(scene, null);
    const expected: Record<string, CategoryId> = {
      pc: "pc_case",
      "monitor-0": "monitor",
      teclado: "keyboard",
      mouse: "mouse",
      cadeira: "chair",
      "extra-luminaria-1": "lamp",
      "extra-planta-1": "plant",
      "extra-poster-1": "poster",
    };
    expect(assembled.items.map((item) => item.key).sort()).toEqual(Object.keys(expected).sort());
    for (const item of assembled.items) {
      expect(asBox(item.body).color, item.key).toBe(CATEGORIES[expected[item.key] ?? "pc_case"].boxColor);
    }
  });

  it("usa a caixa quando o modelo não está no manifesto", () => {
    const body = asBox(itemByKey(assemble(sceneWith(M27), without("monitor_27_flat")), "monitor-0").body);
    expect(body.color).toBe(CATEGORIES.monitor.boxColor);
  });

  it("a caixa tem as medidas do modelo, escaladas como ele", () => {
    const box = asBox(itemByKey(assemble(sceneWith(M32), null), "monitor-0").body);
    expect(box.size[0]).toBeCloseTo(0.615 * 1.19, 6);
    expect(box.size[1]).toBeCloseTo(0.466 * 1.19, 6);
  });

  it("usa a caixa quando o modelo do manifesto é de outra categoria", () => {
    const manifest = withModel("keyboard_full", (entry) => ({ ...entry, category: "monitor" }));
    expect(asBox(itemByKey(assemble(sceneWith(KEYBOARD), manifest), "teclado").body).color).toBe(
      CATEGORIES.keyboard.boxColor,
    );
  });

  it("apoia a caixa na origem e guarda a do modelo como substituta", () => {
    const body = asModel(itemByKey(assemble(sceneWith(M27)), "monitor-0").body);
    const { size, center } = body.fallback;
    expect(center).toEqual([0, size[1] / 2, 0]);
    expect(body.fallback.color).toBe(CATEGORIES.monitor.boxColor);
  });

  it("escala o modelo só nos eixos de scale_axes", () => {
    const body = asModel(itemByKey(assemble(sceneWith({ slot: "teclado", formato: "96" })), "teclado").body);
    expect(body.model.id).toBe("keyboard_full");
    expect(body.scale).toEqual([0.88, 1, 1]);
  });
});

describe("assembleScene: cor", () => {
  it("usa a cor escolhida na cena; sem ela, a padrão da peça", () => {
    const chosen = assemble(sceneWith({ slot: "cadeira", tipo: "gamer", cor: "#ff0000" }));
    expect(asModel(itemByKey(chosen, "cadeira").body).color).toBe("#ff0000");
    const standard = assemble(sceneWith(CHAIR));
    expect(asModel(itemByKey(standard, "cadeira").body).color).toBe(CHAIR_DEFAULT_COLOR);
  });

  it("não pinta modelo sem paint_main", () => {
    const manifest = withModel("chair_gaming", (entry) => ({ ...entry, params: { ...entry.params, color: false } }));
    const scene = sceneWith({ slot: "cadeira", tipo: "gamer", cor: "#ff0000" });
    expect(asModel(itemByKey(assemble(scene, manifest), "cadeira").body).color).toBeUndefined();
  });

  it("pinta o extra com a cor dele na cena; sem ela, a da variante", () => {
    const lamp = asModel(itemByKey(assemble(sceneWith(extra("luminaria", { cor: "#00ff00" }))), "extra-luminaria-1").body);
    expect(lamp.color).toBe("#00ff00");
    const cactus = asModel(itemByKey(assemble(sceneWith(extra("planta", { variante: "cacto" }))), "extra-planta-1").body);
    expect(cactus.color).toBe(EXTRA_TYPE_INFO.planta.variants.find((variant) => variant.id === "cacto")?.cor);
  });
});

describe("assembleScene: PC", () => {
  it("põe o gabinete no socket_pc, espelhado em X, com a cor dele", () => {
    const item = itemByKey(assemble(sceneWith(pc({ cor: "#abcdef" }))), "pc");
    expect(item.position).toEqual(DESK_ANCHORS.desk_120.pc.position);
    expect(item.rotationY).toBe(0);
    expect(item.mirrorX).toBe(true);
    const body = asModel(item.body);
    expect(body.model).toBe(realModel("pc_case_mid"));
    expect(body.color).toBe("#abcdef");
    expect(body.scale).toEqual([1, 1, 1]);
  });

  it.each([
    ["compacto", undefined, "case_compact"],
    ["mini", undefined, "case_mini"],
    ["grande", undefined, "case_full"],
    ["medio", undefined, "pc_case_mid"],
    ["medio", "classico", "pc_case_mid"],
    ["medio", "malha", "case_mid_mesh"],
    ["medio", "madeira", "case_mid_mesh"],
    ["medio", "vidro", "case_mid_glass"],
    ["medio", "panoramico", "case_panoramic"],
  ] as const)("gabinete %s %s: o modelo %s", (tamanho, estilo, modelId) => {
    const item = pc({ tamanho: tamanho as CaseSize, ...(estilo ? { estilo: estilo as CaseStyle } : {}) });
    expect(asModel(itemByKey(assemble(sceneWith(item)), "pc").body).model.id).toBe(modelId);
  });

  it("a frente de madeira só no estilo madeira", () => {
    const parts = (estilo: CaseStyle) => asModel(itemByKey(assemble(sceneWith(pc({ estilo }))), "pc").body).parts;
    expect(parts("madeira")).toMatchObject({ part_front_wood: true });
    expect(parts("malha")).toMatchObject({ part_front_wood: false });
  });

  it("mostra o vidro ou a tampa sólida, nunca os dois", () => {
    for (const shape of [pc(), pc({ tamanho: "compacto" }), pc({ estilo: "vidro" }), pc({ tamanho: "grande" })]) {
      const glass = asModel(itemByKey(assemble(sceneWith(shape)), "pc").body).parts;
      expect(glass).toMatchObject({ part_glass_panel: true, part_side_panel: false });
      const closed = asModel(itemByKey(assemble(sceneWith({ ...shape, lateral: "fechada" })), "pc").body).parts;
      expect(closed).toMatchObject({ part_glass_panel: false, part_side_panel: true });
    }
  });

  it("mostra as N primeiras ventoinhas da frente, nos gabinetes que as têm", () => {
    const fans = (ventoinhas: 0 | 1 | 2 | 3 | undefined) =>
      asModel(itemByKey(assemble(sceneWith(pc({ estilo: "vidro", ...(ventoinhas === undefined ? {} : { ventoinhas }) }))), "pc").body)
        .parts;
    expect(fans(undefined)).toMatchObject({ part_fan_1: true, part_fan_2: true, part_fan_3: true });
    expect(fans(1)).toMatchObject({ part_fan_1: true, part_fan_2: false, part_fan_3: false });
    expect(fans(0)).toMatchObject({ part_fan_1: false, part_fan_2: false, part_fan_3: false });
    expect(asModel(itemByKey(assemble(sceneWith(pc())), "pc").body).parts).not.toHaveProperty("part_fan_1");
  });

  it("a placa de vídeo de longe apaga o RGB quando ele está apagado", () => {
    const gpuOf = (rgb: boolean | undefined) => {
      const body = asModel(itemByKey(assemble(sceneWith(pc({ placa_de_video: { ventoinhas: 2, ...(rgb === undefined ? {} : { rgb }) } }))), "pc").body);
      return asModel(body.attachments[0]?.body ?? body);
    };
    expect(gpuOf(false).rgbOff).toBe(true);
    expect(gpuOf(undefined).rgbOff).toBeUndefined();
  });

  it("o radiador do water cooler na frente tira as ventoinhas da frente do gabinete", () => {
    const water = pc({ estilo: "vidro", ventoinhas: 3, interior: { cooler: { tipo: "water_cooler", lugar: "frente" } } });
    const parts = asModel(itemByKey(assemble(sceneWith(water)), "pc").body).parts;
    expect(parts).toMatchObject({ part_fan_1: false, part_fan_2: false, part_fan_3: false });
  });

  it.each([
    [2, "gpu_2fan"],
    [3, "gpu_3fan"],
  ] as const)("prende a placa de %i ventoinhas (%s) no socket_gpu, girada -90° em Y, com a cor dela", (ventoinhas, modelId) => {
    const body = asModel(
      itemByKey(assemble(sceneWith(pc({ tamanho: "grande", placa_de_video: { ventoinhas, cor: "#ffffff" } }))), "pc").body,
    );
    expect(body.attachments).toHaveLength(1);
    const [gpu] = body.attachments;
    expect(gpu?.socket).toBe(GPU_SOCKET);
    expect(gpu?.rotationY).toBe(GPU_ROTATION_Y);
    expect(GPU_ROTATION_Y).toBeCloseTo(-Math.PI / 2, 10);
    const gpuBody = asModel(gpu?.body ?? body);
    expect(gpuBody.model.id).toBe(modelId);
    expect(gpuBody.scale).toEqual([1, 1, 1]);
    expect(gpuBody.color).toBe("#ffffff");
  });

  it("sem o modelo da placa, desenha a caixa dela a partir do suporte traseiro", () => {
    const body = asModel(
      itemByKey(assemble(sceneWith(pc({ placa_de_video: { ventoinhas: 3 } })), without("gpu_3fan")), "pc").body,
    );
    const box = asBox(body.attachments[0]?.body ?? body);
    expect(box.color).toBe(CATEGORIES.gpu.boxColor);
    expect(box.size[0]).toBeCloseTo(0.3, 6);
    expect(box.center).toEqual([box.size[0] / 2, box.size[1] / 2, 0]);
  });

  it("não prende a placa quando o gabinete é caixa ou o modelo dele não tem socket_gpu", () => {
    const item = pc({ placa_de_video: { ventoinhas: 3 } });
    for (const manifest of [null, without("pc_case_mid")]) {
      const boxCase = itemByKey(assemble(sceneWith(item), manifest), "pc");
      expect(asBox(boxCase.body).color).toBe(CATEGORIES.pc_case.boxColor);
      expect(boxCase.body).not.toHaveProperty("attachments");
      expect(boxCase.mirrorX).toBe(true);
    }
    const noSocket = withModel("pc_case_mid", (entry) => ({ ...entry, sockets: [] }));
    expect(asModel(itemByKey(assemble(sceneWith(item), noSocket), "pc").body).attachments).toEqual([]);
  });

  it("desenha o PC sem placa só com o gabinete, sem encaixe preso", () => {
    const assembled = assemble(sceneWith(pc()));
    expect(assembled.items.map((item) => item.key)).toEqual(["pc"]);
    expect(asModel(itemByKey(assembled, "pc").body).attachments).toEqual([]);
  });
});

describe("assembleScene: gabinete na mesa ou no chão", () => {
  const DESK_PC = DESK_ANCHORS.desk_120.pc;
  /** Face esquerda do gabinete de 0,21 m no socket_pc. */
  const CASE_LEFT = 0.45 - 0.21 / 2;

  const pcOf = (...itens: SceneItem[]) => itemByKey(assemble(sceneWith(...itens)), "pc");

  it("fica no socket_pc sem monitor", () => {
    expect(pcOf(pc({ placa_de_video: { ventoinhas: 3 } })).position).toEqual(DESK_PC.position);
  });

  it("fica no socket_pc ao lado de um 27\" plano, com folga de 1 cm ou mais", () => {
    expect(pcOf(pc(), M27).position).toEqual(DESK_PC.position);
    expect(CASE_LEFT - 0.615 / 2).toBeGreaterThanOrEqual(PC_MONITOR_GAP);
  });

  it.each([
    ["um 32\" plano", monitor(M32)],
    ["um ultrawide plano de 34\"", monitor(M34)],
    ["dois 27\"", monitor(M27, 2)],
  ])("desce para o chão, embaixo da mesa, com %s", (_label, monitorItems) => {
    const drawn = pcOf(pc({ placa_de_video: { ventoinhas: 3 } }), ...monitorItems);
    expect(drawn.position).toEqual(DESK_ANCHORS.desk_120.pcFloor.position);
    expectPosition(drawn.position, [0.4, 0, -0.05]);
    expect(drawn.rotationY).toBe(0);
    expect(drawn.mirrorX).toBe(true);
  });

  it("ao lado de um 27\", só o panorâmico (o mais largo) desce para o chão", () => {
    for (const tamanho of CASE_SIZES) {
      const styles = tamanho === "medio" ? CASE_STYLES : [undefined];
      for (const estilo of styles) {
        const drawn = pcOf(pc({ tamanho, ...(estilo ? { estilo } : {}) }), M27);
        expect(drawn.position[1], `${tamanho} ${estilo ?? ""}`).toBe(estilo === "panoramico" ? 0 : DESK_TOP_Y);
      }
    }
  });

  it("leva a placa junto para o chão, no mesmo encaixe e com o mesmo giro", () => {
    const item = pc({ placa_de_video: { ventoinhas: 3 } });
    const onDesk = pcOf(item);
    const onFloor = pcOf(item, ...monitor(M27, 2));
    expect(onFloor.body).toEqual(onDesk.body);
    expect(asModel(onFloor.body).attachments.map((attachment) => [attachment.socket, attachment.rotationY])).toEqual([
      [GPU_SOCKET, GPU_ROTATION_Y],
    ]);
  });

  it("no chão, o gabinete mais largo que o lugar do contrato anda para a esquerda, longe da perna", () => {
    // O panorâmico tem 0,28 m e o grande 0,24 m: a face direita ficaria perto demais da perna em x = 0,40.
    expectPosition(pcOf(pc({ estilo: "panoramico" }), ...monitor(M27, 2)).position, [0.525 - PC_LEG_GAP - 0.28 / 2, 0, -0.05]);
    expectPosition(pcOf(pc({ tamanho: "grande" }), ...monitor(M27, 2)).position, [0.525 - PC_LEG_GAP - 0.24 / 2, 0, -0.05]);
    expectPosition(pcOf(pc({ tamanho: "mini" }), ...monitor(M27, 2)).position, [0.4, 0, -0.05]);
  });

  it("usa a largura da caixa do monitor e do gabinete sem modelo, como a do modelo", () => {
    for (const manifest of [null, without("monitor_27_flat"), without("pc_case_mid")]) {
      expect(itemByKey(assemble(sceneWith(pc(), M27), manifest), "pc").position).toEqual(DESK_PC.position);
      expect(itemByKey(assemble(sceneWith(pc(), M32), manifest), "pc").position).toEqual(
        DESK_ANCHORS.desk_120.pcFloor.position,
      );
    }
  });

  it("informa o topo do gabinete desenhado, na mesa ou no chão", () => {
    expect(assemble(sceneWith(pc())).pcTop).toBeCloseTo(DESK_TOP_Y + 0.45, 6);
    expect(assemble(sceneWith(pc({ tamanho: "grande" }))).pcTop).toBeCloseTo(DESK_TOP_Y + 0.58, 6);
    expect(assemble(sceneWith(pc(), ...monitor(M27, 2))).pcTop).toBeCloseTo(0.45, 6);
    expect(assemble(sceneWith(pc()), null).pcTop).toBeCloseTo(DESK_TOP_Y + 0.45, 6);
  });
});

describe("assembleScene: onde cada slot põe a peça (para os marcadores)", () => {
  it("sem peças, aponta os encaixes da mesa e o socket_extra", () => {
    const { slotAnchors } = assemble(createEmptyScene());
    const d120 = DESK_ANCHORS.desk_120;
    expect(slotAnchors.pc).toBe(d120.pc);
    expect(slotAnchors.monitor).toBe(d120.monitor);
    expect(slotAnchors.teclado).toBe(d120.keyboard);
    expect(slotAnchors.mouse).toBe(d120.mouse);
    expect(slotAnchors.cadeira).toBe(d120.cadeira);
    expect(slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extras.desk);
  });

  it("aponta o PC onde o gabinete está de fato", () => {
    expect(assemble(sceneWith(pc(), M27)).slotAnchors.pc).toBe(DESK_ANCHORS.desk_120.pc);
    const onFloor = assemble(sceneWith(pc(), ...monitor(M27, 2)));
    expect(onFloor.slotAnchors.pc).toBe(DESK_ANCHORS.desk_120.pcFloor);
    expect(itemByKey(onFloor, "pc").position).toEqual(onFloor.slotAnchors.pc.position);
    // O mais largo anda para a esquerda no chão: o marcador vai junto.
    const wider = assemble(sceneWith(pc({ estilo: "panoramico" }), ...monitor(M27, 2)));
    expect(wider.slotAnchors.pc.surface).toBe("floor");
    expect(itemByKey(wider, "pc").position).toEqual(wider.slotAnchors.pc.position);
  });

  it("sem PC escolhido, aponta onde o gabinete padrão entraria", () => {
    expect(assemble(sceneWith(M27)).slotAnchors.pc).toBe(DESK_ANCHORS.desk_120.pc);
    expect(assemble(sceneWith(M32)).slotAnchors.pc).toBe(DESK_ANCHORS.desk_120.pcFloor);
    expect(assemble(sceneWith(...monitor(M27, 2))).slotAnchors.pc).toBe(DESK_ANCHORS.desk_120.pcFloor);
  });

  it("aponta o encaixe da mesa que o próximo extra usaria", () => {
    expect(assemble(sceneWith(M27)).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extras.desk);
    expect(assemble(sceneWith(M34)).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extraFront);
    expect(assemble(sceneWith(...monitor(M27, 2))).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extraFront);
  });

  it("visita primeiro as superfícies vazias (mesa, chão, parede); com todas usadas, o próximo encaixe livre", () => {
    const assembledWith = (...itens: SceneItem[]) => assemble(sceneWith(...itens));
    expect(assembledWith(extra("luminaria")).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extras.floor);
    expect(assembledWith(extra("planta")).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extras.desk);
    expect(assembledWith(extra("planta"), M34).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extraFront);
    expect(assembledWith(extra("luminaria"), extra("planta")).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extras.wall);
    const full = assembledWith(extra("poster"), extra("planta"), extra("headset"));
    // Sem monitor, a mesa ainda tem lugar à direita do headset: o marcador vai para lá.
    expect(full.slotAnchors.extra.surface).toBe("desk");
    expect(full.slotAnchors.extra.position[0]).toBeGreaterThan(DESK_ANCHORS.desk_120.extras.desk.position[0]);
    expect(full.extrasFull).toBe(false);
  });

  it("marca o slot de cada peça desenhada", () => {
    const assembled = assemble(sceneWith(pc(), ...monitor(M27, 2), MOUSE, extra("poster")));
    expect(assembled.items.map((item) => [item.key, item.slot])).toEqual([
      ["pc", "pc"],
      ["monitor-0", "monitor"],
      ["monitor-1", "monitor"],
      ["mouse", "mouse"],
      ["extra-poster-1", "extra"],
    ]);
  });
});

describe("assembleScene: monitor", () => {
  it("põe um monitor no socket_monitor", () => {
    const assembled = assemble(sceneWith(M27));
    const item = itemByKey(assembled, "monitor-0");
    expect(item.position).toEqual(DESK_ANCHORS.desk_120.monitor.position);
    expect(item.mirrorX).toBe(false);
    expect(assembled.items).toHaveLength(1);
  });

  it("põe o principal no encaixe e o segundo à direita, girado para a cadeira, com folga pequena na quina de dentro", () => {
    const [x, y, z] = DESK_ANCHORS.desk_160.monitor.position;
    const pair = assemble({ ...sceneWith(...monitor(M27, 2)), mesa: { modelo: "desk_160", cor: "#f1f1f1" } });
    const main = itemByKey(pair, "monitor-0");
    const second = itemByKey(pair, "monitor-1");
    expectPosition(main.position, [x, y, z]);
    expect([main.rotationY, second.rotationY]).toEqual([0, -SECOND_MONITOR_TURN]);
    const [innerX, innerZ] = innerCornerOf(second, 0.615, 0.017);
    expect(innerX - (x + 0.615 / 2)).toBeCloseTo(MONITOR_GAP, 6);
    expect(innerZ).toBeCloseTo(z + 0.017, 6);
    expect(MONITOR_GAP).toBeLessThanOrEqual(0.05);
    // Dois 32" (escala 1,19): o pé do segundo sairia do tampo; o par anda para a esquerda só até ele caber.
    const wide = assemble({ ...sceneWith(...monitor(M32, 2)), mesa: { modelo: "desk_160", cor: "#f1f1f1" } });
    const width = 0.615 * 1.19;
    expect(sizeOf(itemByKey(wide, "monitor-0").body)[0]).toBeCloseTo(width, 6);
    expect(itemByKey(wide, "monitor-0").position[0]).toBeLessThan(x);
    expect(standRight(itemByKey(wide, "monitor-1"))).toBeCloseTo(DESK_ANCHORS.desk_160.top.maxX, 6);
  });

  it("informa o topo do monitor para o rótulo", () => {
    const top = assemble(sceneWith(M32)).monitorTop;
    expect(top).toBeCloseTo(DESK_ANCHORS.desk_120.monitor.position[1] + 0.466 * 1.19, 6);
  });
});

describe("assembleScene: teclado, mouse e cadeira", () => {
  it("põe teclado e cadeira no encaixe e o mouse à direita do teclado; só a cadeira gira 180°", () => {
    const assembled = assemble(sceneWith({ slot: "teclado", formato: "96" }, MOUSE, CHAIR));
    for (const slot of ["teclado", "mouse", "cadeira"] as const) {
      const item = itemByKey(assembled, slot);
      expect(item.rotationY).toBe(slot === "cadeira" ? Math.PI : 0);
      expect(item.mirrorX).toBe(false);
    }
    expect(itemByKey(assembled, "teclado").position).toEqual(DESK_ANCHORS.desk_120.keyboard.position);
    expect(itemByKey(assembled, "cadeira").position).toEqual(DESK_ANCHORS.desk_120.cadeira.position);
    // O 96% é o completo a 0,88 em X: o mouse chega mais perto, com a folga do teclado.
    const keyboardRight = -0.08 + (0.44 * 0.88) / 2;
    expectPosition(itemByKey(assembled, "mouse").position, [keyboardRight + KEYBOARD_MOUSE_GAP + 0.065 / 2, 0.75, 0.15]);
    expect(assembled.slotAnchors.mouse.position).toEqual(itemByKey(assembled, "mouse").position);
  });

  it("com o teclado completo, o mouse fica no socket_mouse", () => {
    const assembled = assemble(sceneWith(KEYBOARD, MOUSE));
    expect(itemByKey(assembled, "mouse").position).toEqual(DESK_ANCHORS.desk_120.mouse.position);
    expect(assembled.slotAnchors.mouse).toBe(DESK_ANCHORS.desk_120.mouse);
  });

  it.each(CHAIR_TYPES)("a cadeira %s usa o modelo dela", (tipo) => {
    const body = asModel(itemByKey(assemble(sceneWith({ slot: "cadeira", tipo })), "cadeira").body);
    expect(body.model.id).toBe(tipo === "gamer" ? "chair_gaming" : "chair_ergonomic");
  });
});

describe("assembleScene: extras por superfície", () => {
  it("põe cada extra na sua superfície, seja qual for a ordem na cena", () => {
    const assembled = assemble(sceneWith(extra("poster"), extra("planta"), extra("luminaria")));
    expect(assembled.items.map((item) => item.key).sort()).toEqual(["extra-luminaria-1", "extra-planta-1", "extra-poster-1"]);
    expect(itemByKey(assembled, "extra-luminaria-1").position).toEqual(DESK_ANCHORS.desk_120.extras.desk.position);
    expectPosition(itemByKey(assembled, "extra-planta-1").position, [0.85, 0, -0.1]);
    expect(new Set(assembled.usedExtraSurfaces)).toEqual(new Set(["desk", "floor", "wall"]));
  });

  it("afasta o pôster da parede metade da profundidade do modelo", () => {
    const poster = itemByKey(assemble(sceneWith(extra("poster"))), "extra-poster-1");
    expectPosition(poster.position, [-0.5, 1.3, ROOM.backWallZ + 0.02 / 2]);
    expect(poster.rotationY).toBe(0);
  });

  it("afasta o pôster sem modelo metade da profundidade da caixa", () => {
    const poster = itemByKey(assemble(sceneWith(extra("poster")), without("poster_frame")), "extra-poster-1");
    const box = asBox(poster.body);
    expect(box.color).toBe(CATEGORIES.poster.boxColor);
    expect(poster.position[2]).toBeCloseTo(ROOM.backWallZ + box.size[2] / 2, 6);
    expect(box.center[2]).toBe(0);
  });

  it("desenha todos os extras da mesma superfície: o 1º no lugar de sempre, o seguinte ao lado", () => {
    const assembled = assemble(sceneWith(extra("luminaria"), extra("planta"), extra("headset")));
    expect(assembled.items.map((item) => item.key)).toEqual(["extra-luminaria-1", "extra-headset-1", "extra-planta-1"]);
    expect(itemByKey(assembled, "extra-luminaria-1").position).toEqual(DESK_ANCHORS.desk_120.extras.desk.position);
    expect(itemByKey(assembled, "extra-headset-1").position[0]).toBeGreaterThan(DESK_ANCHORS.desk_120.extras.desk.position[0]);
  });

  it("com id, a chave é dele e não muda quando um extra anterior sai", () => {
    const lamp = extra("luminaria", { id: "e1" });
    const plant = extra("planta", { id: "e2" });
    const otherLamp = extra("luminaria", { id: "e3" });
    const keys = (scene: Scene) => assemble(scene).items.map((item) => item.key).sort();
    expect(keys(sceneWith(lamp, plant, otherLamp))).toEqual(["extra-e1", "extra-e2", "extra-e3"]);
    expect(keys(sceneWith(plant, otherLamp))).toEqual(["extra-e2", "extra-e3"]);
  });

  it("o mesmo tipo duas vezes: duas chaves, cada um no seu lugar", () => {
    const assembled = assemble(sceneWith(extra("luminaria"), extra("luminaria", { variante: "cogumelo" })));
    const [first, second] = [itemByKey(assembled, "extra-luminaria-1"), itemByKey(assembled, "extra-luminaria-2")];
    expect(asModel(first.body).model.id).toBe("lamp_desk");
    expect(asModel(second.body).model.id).toBe("lamp_small");
    expect(first.position).not.toEqual(second.position);
  });

  it("deixa a luminária no socket_extra sem monitor, ao lado do 27\" e do 32\"", () => {
    for (const itens of [[], [M27], [M32]]) {
      const lamp = itemByKey(assemble(sceneWith(...itens, extra("luminaria"))), "extra-luminaria-1");
      expect(lamp.position).toEqual(DESK_ANCHORS.desk_120.extras.desk.position);
    }
  });

  it("leva a luminária para a frente com o ultrawide de 34\" e com dois monitores", () => {
    for (const itens of [[M34], monitor(M27, 2)]) {
      const lamp = itemByKey(assemble(sceneWith(extra("luminaria"), ...itens)), "extra-luminaria-1");
      expect(lamp.position).toEqual(DESK_ANCHORS.desk_120.extraFront.position);
      expectPosition(lamp.position, [-0.48, 0.75, 0.12]);
    }
  });

  it.each(MONITOR_FORMATS.flatMap((formato) => MONITOR_SIZES[formato].map((tamanho) => [formato, tamanho] as const)))(
    "%s de %i\": no socket_extra, a luminária fica a 1 cm ou mais do monitor; sem lugar, vai para a frente",
    (formato, tamanho) => {
      const assembled = assemble(sceneWith({ ...M27, formato, tamanho }, extra("luminaria")));
      const lamp = itemByKey(assembled, "extra-luminaria-1");
      const drawnMonitor = itemByKey(assembled, "monitor-0");
      if (lamp.position[2] === DESK_ANCHORS.desk_120.extras.desk.position[2]) {
        const lampRight = lamp.position[0] + sizeOf(lamp.body)[0] / 2;
        const monitorLeft = drawnMonitor.position[0] - sizeOf(drawnMonitor.body)[0] / 2;
        expect(monitorLeft - lampRight).toBeGreaterThanOrEqual(DESK_EXTRA_GAP - 1e-9);
      } else {
        expect(lamp.position).toEqual(DESK_ANCHORS.desk_120.extraFront.position);
      }
    },
  );

  describe("o 1º extra da mesa com o segundo monitor à esquerda", () => {
    const PAIRS = MONITOR_FORMATS.flatMap((formato) =>
      MONITOR_SIZES[formato].map((tamanho) => ({ ...M27, formato, tamanho })),
    );
    const onDesk = (desk: DeskModelId, ...itens: SceneItem[]): Scene => ({
      ...sceneWith(...itens),
      mesa: { modelo: desk, cor: "#f1f1f1" },
    });
    const outcomeOf = (assembled: AssembledScene, index: number) =>
      assembled.extras.find((outcome) => outcome.index === index);

    it.each(["desk_120", "desk_140", "desk_160"] as const)(
      "%s: fica do lado oposto ao segundo, no simétrico do lugar da direita (com e sem caixas de som); o gabinete, no chão",
      (desk) => {
        const { top } = DESK_ANCHORS[desk];
        let compared = 0;
        for (const [main, second] of PAIRS.flatMap((main) => PAIRS.map((second) => [main, second] as const))) {
          for (const speakers of [[], [extra("caixas_de_som")]]) {
            const itens = (lado?: "esquerda") => [
              pc(),
              main,
              { ...second, ...(lado ? { lado } : {}) },
              KEYBOARD,
              MOUSE,
              extra("luminaria"),
              ...speakers,
            ];
            const right = assemble(onDesk(desk, ...itens()));
            const left = assemble(onDesk(desk, ...itens("esquerda")));
            if (!left.items.some((item) => item.key === "monitor-1")) continue;
            const label = `${main.formato} ${main.tamanho}" + ${second.formato} ${second.tamanho}"${speakers.length ? ", com caixas de som" : ""}`;
            const [rightLamp, leftLamp] = [itemByKey(right, "extra-luminaria-1"), itemByKey(left, "extra-luminaria-1")];
            expect(leftLamp.position[0], label).toBeCloseTo(top.minX + top.maxX - rightLamp.position[0], 9);
            expect(leftLamp.position[2], label).toBe(rightLamp.position[2]);
            expect(outcomeOf(right, 0)?.encaixe, label).toBe("mesa_esquerda_1");
            expect(outcomeOf(left, 0)?.encaixe, label).toBe("mesa_direita_1");
            expect(itemByKey(left, "pc").position, label).toEqual(itemByKey(right, "pc").position);
            expect(itemByKey(left, "pc").position[1], label).toBe(0);
            compared += 1;
          }
        }
        expect(compared).toBeGreaterThan(100);
      },
    );

    it("desk_l: fica no braço da mesa, como com o segundo à direita, se o segundo girado não entra nele; senão vai para outro lugar, sem cruzar o segundo", () => {
      const { extraFront } = DESK_ANCHORS.desk_l;
      let onArm = 0;
      let moved = 0;
      for (const suporte of ["pe", "braco"] as const) {
        for (const [main, second] of PAIRS.flatMap((main) => PAIRS.map((second) => [main, second] as const))) {
          const itens = [
            { ...main, suporte },
            { ...second, suporte, lado: "esquerda" as const },
          ];
          const assembled = assemble(onDesk("desk_l", pc(), ...itens, KEYBOARD, MOUSE, extra("luminaria")));
          const drawnSecond = assembled.items.find((item) => item.key === "monitor-1");
          if (!drawnSecond) continue;
          const label = `${main.formato} ${main.tamanho}" + ${second.formato} ${second.tamanho}" (${suporte})`;
          const lamp = assembled.items.find((item) => item.key === "extra-luminaria-1");
          if (lamp?.position.every((value, axis) => value === extraFront.position[axis])) {
            expect(outcomeOf(assembled, 0)?.encaixe, label).toBe("mesa_esquerda_1");
            onArm += 1;
          } else {
            moved += 1;
          }
          if (!lamp) continue;
          const lampSolids = itemBoxes(lamp).map((box) => axisSolid("luminária", box.min, box.max));
          const crossing = monitorSolids(drawnSecond).filter((solid) => lampSolids.some((own) => solidsCross(own, solid)));
          expect(
            crossing.map((solid) => solid.name),
            label,
          ).toEqual([]);
        }
      }
      expect(onArm).toBeGreaterThan(100);
      expect(moved).toBeGreaterThan(0);
    });

    it("com um monitor só, o lado não conta: a luminária fica no lugar de sempre", () => {
      const assembled = assemble(onDesk("desk_140", { ...M27 }, extra("luminaria")));
      expect(itemByKey(assembled, "extra-luminaria-1").position).toEqual(DESK_ANCHORS.desk_140.extras.desk.position);
    });
  });

  it("não muda os encaixes do chão e da parede por causa do monitor", () => {
    const assembled = assemble(sceneWith(...monitor(M34, 2), extra("planta"), extra("poster")));
    expect(itemByKey(assembled, "extra-planta-1").position).toEqual(DESK_ANCHORS.desk_120.extras.floor.position);
    expect(itemByKey(assembled, "extra-poster-1").position[0]).toBe(DESK_ANCHORS.desk_120.extras.wall.position[0]);
  });

  it("mede o modelo pelas dimensões do manifesto vezes a escala da variante (planta média, 1,4)", () => {
    const body = asModel(itemByKey(assemble(sceneWith(extra("planta", { variante: "media" }))), "extra-planta-1").body);
    const size = sizeOf(body);
    const { x, y, z } = realModel("plant_small").dimensions_m;
    expect(size[0]).toBeCloseTo(x * 1.4, 6);
    expect(size[1]).toBeCloseTo(y * 1.4, 6);
    expect(size[2]).toBeCloseTo(z * 1.4, 6);
  });
});

describe("assembleScene: chaves", () => {
  const full = sceneWith(
    pc({ placa_de_video: { ventoinhas: 3 } }),
    ...monitor(M27, 2),
    KEYBOARD,
    MOUSE,
    CHAIR,
    extra("luminaria"),
    extra("planta"),
    extra("poster"),
  );

  it("dá chaves únicas e estáveis entre montagens", () => {
    const keys = assemble(full).items.map((item) => item.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual([
      "pc",
      "monitor-0",
      "monitor-1",
      "teclado",
      "mouse",
      "cadeira",
      "extra-luminaria-1",
      "extra-planta-1",
      "extra-poster-1",
    ]);
    const recolored = { ...full, mesa: { ...full.mesa, cor: "#000000" } };
    expect(assemble(recolored).items.map((item) => item.key)).toEqual(keys);
  });

  it("dá as mesmas chaves, na mesma ordem, seja qual for a ordem dos itens na cena", () => {
    const keys = assemble(full).items.map((item) => item.key);
    expect(assemble(sceneWith(...[...full.itens].reverse())).items.map((item) => item.key)).toEqual(keys);
  });

  it("mantém a chave do slot ao trocar as opções da peça e a do segundo monitor ao voltar a um", () => {
    const before = assemble(sceneWith(pc(), ...monitor(M27, 2)));
    const after = assemble(sceneWith(pc({ tamanho: "grande", lateral: "fechada" }), M34));
    expect(before.items.map((item) => item.key)).toEqual(["pc", "monitor-0", "monitor-1"]);
    expect(after.items.map((item) => item.key)).toEqual(["pc", "monitor-0"]);
  });

  it("não muda a cena de entrada", () => {
    const copy = structuredClone(full);
    assemble(full);
    expect(full).toEqual(copy);
  });
});

interface SlotCase {
  label: string;
  categoria: CategoryId;
  modelId: string;
  item: SceneItem;
  key: string;
}

/** Cada lugar onde uma peça é desenhada sozinha, com o modelo real dela. */
const SLOT_CASES: readonly SlotCase[] = [
  { label: "gabinete", categoria: "pc_case", modelId: "pc_case_mid", item: pc(), key: "pc" },
  { label: "monitor", categoria: "monitor", modelId: "monitor_27_flat", item: M27, key: "monitor-0" },
  { label: "teclado", categoria: "keyboard", modelId: "keyboard_full", item: KEYBOARD, key: "teclado" },
  { label: "mouse", categoria: "mouse", modelId: "mouse_basic", item: MOUSE, key: "mouse" },
  { label: "cadeira gamer", categoria: "chair", modelId: "chair_gaming", item: CHAIR, key: "cadeira" },
  {
    label: "cadeira ergonômica",
    categoria: "chair",
    modelId: "chair_ergonomic",
    item: { slot: "cadeira", tipo: "ergonomica" },
    key: "cadeira",
  },
  { label: "headset", categoria: "headset", modelId: "headset_basic", item: extra("headset"), key: "extra-headset-1" },
  { label: "luminária", categoria: "lamp", modelId: "lamp_desk", item: extra("luminaria"), key: "extra-luminaria-1" },
  { label: "planta", categoria: "plant", modelId: "plant_small", item: extra("planta"), key: "extra-planta-1" },
  { label: "pôster", categoria: "poster", modelId: "poster_frame", item: extra("poster", { variante: "a3" }), key: "extra-poster-1" },
];

/** A caixa pode diferir do modelo em 10% ou 1 cm, o que for maior. */
function expectNear(actual: number, expected: number, label: string) {
  expect(Math.abs(actual - expected), label).toBeLessThanOrEqual(Math.max(0.1 * expected, 0.01));
}

describe("assembleScene com o public/models/manifest.json real", () => {
  it.each(SLOT_CASES)(
    "$label: desenha o modelo real e, sem ele no manifesto, a caixa da categoria no mesmo lugar",
    ({ categoria, modelId, item, key }) => {
      const drawnModel = itemByKey(assemble(sceneWith(item)), key);
      const drawnBox = itemByKey(assemble(sceneWith(item), without(modelId)), key);

      const body = asModel(drawnModel.body);
      expect(body.model.id).toBe(modelId);
      expect(body.model.category).toBe(categoria);
      expect(body.fallback.color).toBe(CATEGORIES[categoria].boxColor);

      expect(asBox(drawnBox.body).color).toBe(CATEGORIES[categoria].boxColor);
      expectPosition(drawnBox.position, drawnModel.position);
      expect(drawnBox.rotationY).toBe(drawnModel.rotationY);
      expect(drawnBox.mirrorX).toBe(drawnModel.mirrorX);
    },
  );

  it.each(SLOT_CASES)("$label: a caixa tem a largura e a altura do modelo real e se apoia na origem", ({ modelId, item, key }) => {
    const box = asBox(itemByKey(assemble(sceneWith(item), null), key).body);
    const { x, y } = realModel(modelId).dimensions_m;
    expectNear(box.size[0], x, "largura");
    expectNear(box.size[1], y, "altura");
    expect(box.center).toEqual([0, box.size[1] / 2, 0]);
  });

  it("a caixa do pôster tem a profundidade do modelo, para encostar na parede igual", () => {
    expect(asBox(itemByKey(assemble(sceneWith(extra("poster")), null), "extra-poster-1").body).size[2]).toBeCloseTo(
      realModel("poster_frame").dimensions_m.z,
      6,
    );
  });

  it("um 27\" fica no socket_monitor com a largura do modelo; com dois, a quina de dentro do segundo fica a 2 cm do principal", () => {
    const one = assemble(sceneWith(M27));
    const drawn = itemByKey(one, "monitor-0");
    expectPosition(drawn.position, [0, 0.75, -0.12]);
    expect(sizeOf(drawn.body)[0]).toBeCloseTo(0.615, 6);
    expect(one.monitorTop).toBeCloseTo(0.75 + 0.466, 6);
    // Na desk_120, o pé do segundo, girado, sairia do tampo com o principal no encaixe: o par anda para a esquerda.
    const two = assemble(sceneWith(...monitor(M27, 2)));
    const main = itemByKey(two, "monitor-0");
    const second = itemByKey(two, "monitor-1");
    expect(main.position[1]).toBe(0.75);
    expect(main.position[2]).toBe(-0.12);
    expect(main.position[0]).toBeLessThan(0);
    expect(standRight(second)).toBeCloseTo(0.6, 6);
    expect(innerCornerOf(second, 0.615, 0.017)[0] - (main.position[0] + 0.615 / 2)).toBeCloseTo(MONITOR_GAP, 6);
  });

  it("dois monitores sem modelo usam a largura da caixa para a folga", () => {
    const assembled = assemble(sceneWith(...monitor(M24, 2)), null);
    const left = itemByKey(assembled, "monitor-0");
    const right = itemByKey(assembled, "monitor-1");
    const width = asBox(left.body).size[0];
    expect(width).toBeCloseTo(0.615 * (24 / 27), 2);
    const [innerX, innerZ] = innerCornerOf(right, width, 0.017);
    expect(innerX - (left.position[0] + width / 2)).toBeCloseTo(MONITOR_GAP, 6);
    expect(innerZ).toBeCloseTo(left.position[2] + 0.017, 6);
    // Sem o modelo, no mesmo lugar que com ele.
    expect(right.position).toEqual(itemByKey(assemble(sceneWith(...monitor(M24, 2))), "monitor-1").position);
  });

  it("põe o headset na mesa: no socket_extra sozinho, com 27\" e com 32\"; na frente com o ultrawide de 34\"", () => {
    const SOCKET_EXTRA: Vec3 = [-0.48, 0.75, -0.12];
    const DESK_FRONT: Vec3 = [-0.48, 0.75, 0.12];
    const alone = assemble(sceneWith(extra("headset")));
    expectPosition(itemByKey(alone, "extra-headset-1").position, SOCKET_EXTRA);
    expect(alone.usedExtraSurfaces).toEqual(new Set(["desk"]));
    for (const fits of [M27, M32]) {
      expectPosition(itemByKey(assemble(sceneWith(fits, extra("headset"))), "extra-headset-1").position, SOCKET_EXTRA);
    }
    expectPosition(itemByKey(assemble(sceneWith(M34, extra("headset"))), "extra-headset-1").position, DESK_FRONT);
  });

  it("põe a planta no chão em (0,85, 0, -0,10) e o pôster a 1 cm da parede, em z = -0,31", () => {
    const assembled = assemble(sceneWith(extra("planta"), extra("poster")));
    expectPosition(itemByKey(assembled, "extra-planta-1").position, [0.85, 0, -0.1]);
    const drawnPoster = itemByKey(assembled, "extra-poster-1");
    expectPosition(drawnPoster.position, [-0.5, 1.3, -0.31]);
    expect(drawnPoster.position[2] - sizeOf(drawnPoster.body)[2] / 2).toBeCloseTo(ROOM.backWallZ, 6);
    expect(assembled.usedExtraSurfaces).toEqual(new Set(["floor", "wall"]));
  });
});

interface Bounds {
  min: Vec3;
  max: Vec3;
}

/**
 * Caixa do item com a origem no centro da base. Sem giro, ou com 180° (a
 * cadeira): aí a caixa centrada é a conservadora, porque o encosto real deixa
 * a caixa 7 cm para trás, longe da mesa.
 */
function boundsOf(item: AssembledItem): Bounds {
  const [width, height, depth] = sizeOf(item.body);
  const [x, y, z] = item.position;
  return {
    min: [x - width / 2, y, z - depth / 2],
    max: [x + width / 2, y + height, z + depth / 2],
  };
}

function box(min: Vec3, max: Vec3): Bounds {
  return { min, max };
}

function overlaps(a: Bounds, b: Bounds): boolean {
  return [0, 1, 2].every((axis) => {
    const aMin = a.min[axis] ?? 0;
    const aMax = a.max[axis] ?? 0;
    const bMin = b.min[axis] ?? 0;
    const bMax = b.max[axis] ?? 0;
    return aMin < bMax && bMin < aMax;
  });
}

function collisionsOf(items: readonly AssembledItem[]): string[] {
  return items.flatMap((a, index) =>
    items
      .slice(index + 1)
      .filter((b) => overlaps(boundsOf(a), boundsOf(b)))
      .map((b) => `${a.key} atravessa ${b.key}`),
  );
}

/**
 * Tampo, pés e travessas da `desk_120`, como em tools/blender/desk_120.py:
 * tampo de 3 cm, pés de 4,5 cm a 3 cm da borda (face interna em x = ±0,525) e
 * travessas de 6 x 2 cm logo abaixo do tampo (de y = 0,66 a 0,72).
 */
const DESK_PARTS: Readonly<Record<string, Bounds>> = (() => {
  const legOuterX = 0.57;
  const legInnerX = 0.525;
  const legOuterZ = 0.27;
  const legInnerZ = 0.225;
  const under = 0.72;
  const apronBottom = 0.66;
  const parts: Record<string, Bounds> = {
    tampo: box([-0.6, under, -0.3], [0.6, 0.75, 0.3]),
    "travessa de trás": box([-0.535, apronBottom, -0.27], [0.535, under, -0.25]),
    "travessa da frente": box([-0.535, apronBottom, 0.25], [0.535, under, 0.27]),
    "travessa da esquerda": box([-0.57, apronBottom, -0.235], [-0.55, under, 0.235]),
    "travessa da direita": box([0.55, apronBottom, -0.235], [0.57, under, 0.235]),
  };
  for (const [side, sx] of [["esquerdo", -1], ["direito", 1]] as const) {
    for (const [end, sz] of [["de trás", -1], ["da frente", 1]] as const) {
      const xs = [sx * legInnerX, sx * legOuterX].sort((a, b) => a - b);
      const zs = [sz * legInnerZ, sz * legOuterZ].sort((a, b) => a - b);
      parts[`pé ${side} ${end}`] = box([xs[0] ?? 0, 0, zs[0] ?? 0], [xs[1] ?? 0, under, zs[1] ?? 0]);
    }
  }
  return parts;
})();

describe("assembleScene: peças da mesa não se atravessam (manifesto real)", () => {
  const PC_WITH_GPU = pc({ placa_de_video: { ventoinhas: 3 } });

  it.each([
    ["um 27\"", "desk", M27, 1],
    ["um 32\"", "floor", M32, 1],
    ["um ultrawide plano de 34\"", "floor", M34, 1],
    ["dois 27\"", "floor", M27, 2],
  ] as const)("%s com PC (gabinete: %s), teclado completo, mouse e luminária", (_label, pcSurface, monitorItem, quantidade) => {
    const assembled = assemble(sceneWith(PC_WITH_GPU, ...monitor(monitorItem, quantidade), KEYBOARD, MOUSE, extra("luminaria")));
    const pcAnchor = pcSurface === "desk" ? DESK_ANCHORS.desk_120.pc : DESK_ANCHORS.desk_120.pcFloor;
    expect(itemByKey(assembled, "pc").position).toEqual(pcAnchor.position);
    const onDesk = assembled.items.filter((item) => item.position[1] === DESK_TOP_Y);
    expect(onDesk).toHaveLength((pcSurface === "desk" ? 4 : 3) + quantidade);
    expect(collisionsOf(assembled.items)).toEqual([]);
  });

  describe("gabinete no chão, embaixo da mesa", () => {
    const assembled = assemble(
      sceneWith(PC_WITH_GPU, ...monitor(M27, 2), KEYBOARD, MOUSE, CHAIR, extra("luminaria"), extra("planta"), extra("poster")),
    );
    const drawnPc = itemByKey(assembled, "pc");
    const pcBounds = boundsOf(drawnPc);

    it("fica no chão, em (0,40, 0, -0,05), com o gabinete real de 0,21 x 0,45 x 0,45", () => {
      expectPosition(drawnPc.position, [0.4, 0, -0.05]);
      expect(asModel(drawnPc.body).model.id).toBe("pc_case_mid");
      expect(sizeOf(drawnPc.body)).toEqual([0.21, 0.45, 0.45]);
    });

    it("não atravessa a cadeira, a planta nem as outras peças", () => {
      const hits = assembled.items
        .filter((item) => item !== drawnPc && overlaps(pcBounds, boundsOf(item)))
        .map((item) => item.key);
      expect(hits).toEqual([]);
    });

    it("não atravessa o tampo, os pés nem as travessas da mesa", () => {
      const hits = Object.entries(DESK_PARTS)
        .filter(([, part]) => overlaps(pcBounds, part))
        .map(([name]) => name);
      expect(hits).toEqual([]);
    });

    it("deixa 2 cm até o pé da direita, cabe sob a travessa e não encosta na parede de fundo", () => {
      expect(0.525 - pcBounds.max[0]).toBeCloseTo(0.02, 6);
      expect(pcBounds.max[1]).toBeLessThan(0.66);
      expect(pcBounds.min[2] - ROOM.backWallZ).toBeCloseTo(0.045, 6);
    });

    it("fica atrás da frente da cadeira (a partir de z = 0,20) e longe da planta", () => {
      const chairBounds = boundsOf(itemByKey(assembled, "cadeira"));
      const plantBounds = boundsOf(itemByKey(assembled, "extra-planta-1"));
      expect(chairBounds.min[2]).toBeCloseTo(0.55 - 0.701 / 2, 6);
      expect(chairBounds.min[2] - pcBounds.max[2]).toBeGreaterThanOrEqual(0.02);
      expect(plantBounds.min[0] - pcBounds.max[0]).toBeGreaterThanOrEqual(0.2);
    });
  });
});

describe("assembleScene: casos de borda", () => {
  it("o 1º extra da mesa, seja qual for o tipo, fica no lugar de sempre; o outro vai ao lado", () => {
    const lampLast = assemble(sceneWith(extra("headset"), extra("luminaria")));
    expect(lampLast.items.map((item) => item.key)).toEqual(["extra-headset-1", "extra-luminaria-1"]);
    expect(itemByKey(lampLast, "extra-headset-1").position).toEqual(DESK_ANCHORS.desk_120.extras.desk.position);
    const headsetLast = assemble(sceneWith(extra("luminaria"), extra("headset")));
    expect(headsetLast.items.map((item) => item.key)).toEqual(["extra-luminaria-1", "extra-headset-1"]);
    expect(headsetLast.usedExtraSurfaces).toEqual(new Set(["desk"]));
  });

  function numbersOf(body: ItemBody): number[] {
    if (body.kind === "box") {
      return [...body.size, ...body.center];
    }
    return [
      ...body.scale,
      ...sizeOf(body),
      ...numbersOf(body.fallback),
      ...body.attachments.flatMap((attachment) => [attachment.rotationY, ...numbersOf(attachment.body)]),
    ];
  }

  /** Cada opção de cada peça aparece em alguma cena. */
  const SWEEP: SceneItem[][] = [
    ...CASE_SIZES.flatMap((tamanho) =>
      (tamanho === "medio" ? CASE_STYLES : [undefined]).map((estilo) => [
        pc({ tamanho, ...(estilo ? { estilo } : {}), placa_de_video: { ventoinhas: 2 } }),
      ]),
    ),
    ...MONITOR_FORMATS.flatMap((formato) =>
      MONITOR_SIZES[formato].map((tamanho) => monitor({ ...M27, formato, tamanho }, 2)),
    ),
    ...KEYBOARD_FORMATS.map((formato) => [{ slot: "teclado", formato } as SceneItem, MOUSE]),
    ...CHAIR_TYPES.map((tipo) => [{ slot: "cadeira", tipo } as SceneItem]),
    EXTRA_TYPES.flatMap((tipo) => EXTRA_TYPE_INFO[tipo].variants.map(({ id }) => extra(tipo, { variante: id }))).slice(0, 12),
  ];

  it.each([
    ["modelos reais", REAL_MANIFEST],
    ["caixas", null],
  ] as const)("não gera NaN nem infinito em nenhuma opção de peça (%s)", (_label, manifest) => {
    for (const itens of SWEEP) {
      const assembled = assemble(sceneWith(...itens), manifest);
      expect(assembled.items.length).toBeGreaterThan(0);
      const numbers = assembled.items.flatMap((item) => [...item.position, item.rotationY, ...numbersOf(item.body)]);
      expect(numbers.filter((value) => !Number.isFinite(value)), JSON.stringify(itens)).toEqual([]);
    }
  });
});

describe("assembleScene: vários extras por superfície (T86)", () => {
  const on = (desk: DeskModelId, ...itens: SceneItem[]): Scene => {
    const empty = createEmptyScene();
    return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
  };
  const many = (count: number, tipo: ExtraType, superficie?: "mesa" | "prateleira" | "chao" | "parede") =>
    Array.from({ length: count }, () => extra(tipo, superficie ? { superficie } : {}));
  const drawnExtras = (assembled: AssembledScene) => assembled.items.filter((item) => item.slot === "extra");

  /** As caixas de dois itens se cruzam (com tolerância de 1 mm). */
  function crosses(a: AssembledItem, b: AssembledItem): boolean {
    const [boxA, boxB] = [itemBoxOf(a), itemBoxOf(b)];
    return [0, 1, 2].every(
      (axis) =>
        (boxA.min[axis] ?? 0) < (boxB.max[axis] ?? 0) - 0.001 && (boxB.min[axis] ?? 0) < (boxA.max[axis] ?? 0) - 0.001,
    );
  }

  function expectNoOverlap(assembled: AssembledScene) {
    const solid = assembled.items.filter((item) => item.slot !== "tapete" && item.key !== MONITOR_ARM_KEY);
    for (const extraItem of drawnExtras(assembled)) {
      for (const other of solid) {
        if (other !== extraItem) expect(crosses(extraItem, other), `${extraItem.key} × ${other.key}`).toBe(false);
      }
    }
  }

  function expectOnDesk(assembled: AssembledScene, desk: DeskModelId) {
    const { top } = DESK_ANCHORS[desk];
    const arm = DESK_LAYOUTS[desk].arm;
    for (const item of drawnExtras(assembled).filter((entry) => entry.position[1] === DESK_ANCHORS[desk].topY)) {
      const itemBox = itemBoxOf(item);
      const inside = (rect: { minX: number; maxX: number; minZ: number; maxZ: number }) =>
        itemBox.min[0] >= rect.minX - 1e-6 &&
        itemBox.max[0] <= rect.maxX + 1e-6 &&
        itemBox.min[2] >= rect.minZ - 1e-6 &&
        itemBox.max[2] <= rect.maxZ + 1e-6;
      expect(inside(top) || (arm !== null && inside(arm)), item.key).toBe(true);
    }
  }

  it.each(DESK_MODEL_IDS)("%s: 1 monitor, até 6 extras na mesa lado a lado, sem cruzar nada nem passar da borda", (desk) => {
    const assembled = assemble(on(desk, M27, ...many(6, "luminaria")));
    const deskExtras = assembled.extras.filter((outcome) => outcome.blocker === null);
    expect(deskExtras.length).toBeGreaterThanOrEqual(2);
    expect(assembled.extras[0]?.encaixe).toBe("mesa_esquerda_1");
    expectNoOverlap(assembled);
    expectOnDesk(assembled, desk);
    for (const outcome of assembled.extras.filter((entry) => entry.blocker !== null)) {
      expect(["sem_espaco", "cheia"]).toContain(outcome.blocker);
    }
  });

  it("desk_160 sem gabinete: 4 luminárias na mesa, duas de cada lado, na ordem esquerda, direita, esquerda, direita", () => {
    const assembled = assemble(on("desk_160", M27, ...many(4, "luminaria")));
    expect(assembled.extras.map((outcome) => outcome.encaixe)).toEqual([
      "mesa_esquerda_1",
      "mesa_direita_1",
      "mesa_esquerda_2",
      "mesa_direita_2",
    ]);
    expect(drawnExtras(assembled)[0]?.position).toEqual(DESK_ANCHORS.desk_160.extras.desk.position);
    expectNoOverlap(assembled);
  });

  it("o 7º extra da mesa é recusado: a mesa leva até 6", () => {
    const assembled = assemble(on("desk_160", ...many(5, "headset"), ...many(2, "luminaria")));
    expect(assembled.extras.filter((outcome) => outcome.blocker === null)).toHaveLength(6);
    expect(assembled.extras[6]?.blocker).toBe("cheia");
  });

  it.each([
    ["dois monitores", monitor(M27, 2)],
    ["monitor em retrato", [{ ...M27, orientacao: "retrato" } as SceneItem]],
    ["monitor no braço", [{ ...M27, suporte: "braco" } as SceneItem]],
    ["gabinete na mesa à direita", [M27, pc({ posicao: "mesa_direita" })]],
    ["gabinete na mesa à esquerda", [M27, pc({ posicao: "mesa_esquerda" })]],
  ])("%s: os extras da mesa desviam de tudo no tampo", (_label, fixed) => {
    for (const desk of DESK_MODEL_IDS) {
      const assembled = assemble(on(desk, ...fixed, ...many(4, "headset")));
      expectNoOverlap(assembled);
      expectOnDesk(assembled, desk);
    }
  });

  it("gaveteiro à direita: os extras da mesa e do chão ficam iguais (a mesa espelha só embaixo)", () => {
    const itens = [M27, ...many(3, "headset"), ...many(2, "planta")];
    const left = assemble(on("desk_120_drawers", ...itens));
    const scene = on("desk_120_drawers", ...itens);
    const right = assemble({ ...scene, mesa: { ...scene.mesa, gaveteiro: "direita" } });
    expect(drawnExtras(right).map((item) => item.position)).toEqual(drawnExtras(left).map((item) => item.position));
    expectNoOverlap(right);
  });

  it("chão: a 1ª planta no lugar de sempre, a 2ª do outro lado da mesa, a 3ª recusada", () => {
    const assembled = assemble(on("desk_120", ...many(3, "planta")));
    const [first, second] = drawnExtras(assembled);
    expect(first?.position).toEqual(DESK_ANCHORS.desk_120.extras.floor.position);
    expect(second?.position[0]).toBeLessThan(DESK_ANCHORS.desk_120.top.minX);
    expect(second?.position[0]).toBeGreaterThan(ROOM.leftWallX);
    expect(assembled.extras.map((outcome) => outcome.blocker)).toEqual([null, null, "cheia"]);
  });

  it("parede: o 1º pôster no lugar de sempre, os outros ao lado, sem cruzar nada; o 4º recusado", () => {
    const assembled = assemble(on("desk_120", M27, ...many(4, "poster")));
    const drawn = drawnExtras(assembled);
    expect(drawn[0]?.position[0]).toBe(DESK_ANCHORS.desk_120.extras.wall.position[0]);
    expect(drawn).toHaveLength(3);
    expect(assembled.extras[3]?.blocker).toBe("cheia");
    expectNoOverlap(assembled);
  });

  it.each(DESK_MODEL_IDS)("%s: com a prateleira e o painel, nenhum pôster fica atrás da prateleira", (desk) => {
    const assembled = assemble({ ...on(desk, M27, ...many(3, "poster")), prateleira: { painel: true } });
    const shelf = assembled.wallShelf.layout.shelf;
    if (!shelf) return;
    const [sx, sy] = shelf.position;
    for (const poster of drawnExtras(assembled)) {
      const posterBox = itemBoxOf(poster);
      const crossesX = posterBox.min[0] < sx + shelf.width / 2 && posterBox.max[0] > sx - shelf.width / 2;
      const crossesY = posterBox.min[1] < sy + 0.025 + 0.47 && posterBox.max[1] > sy;
      expect(crossesX && crossesY, poster.key).toBe(false);
    }
  });

  it("prateleira: 4 objetos em cima, nos encaixes da esquerda para a direita; o 5º recusado (cheia)", () => {
    const itens = [...many(2, "headset", "prateleira"), ...many(3, "luminaria", "prateleira")];
    const assembled = assemble({ ...on("desk_120", M27, ...itens), prateleira: {} });
    expect(assembled.extras.map((outcome) => outcome.encaixe)).toEqual([
      "socket_item_1",
      "socket_item_2",
      "socket_item_3",
      "socket_item_4",
      null,
    ]);
    expect(assembled.extras[4]?.blocker).toBe("cheia");
    const shelf = assembled.wallShelf.layout.shelf;
    for (const item of drawnExtras(assembled)) {
      expect(item.position[1]).toBeCloseTo((shelf?.position[1] ?? 0) + 0.025, 6);
    }
  });

  it("prateleira: sem ela na cena, o extra fica guardado e não aparece, com o motivo", () => {
    const assembled = assemble(on("desk_120", extra("luminaria", { superficie: "prateleira" })));
    expect(drawnExtras(assembled)).toEqual([]);
    expect(assembled.extras).toEqual([{ index: 0, superficie: "prateleira", encaixe: null, blocker: "sem_prateleira" }]);
  });

  it("prateleira: a planta pequena, de 0,245 m de fundo, não cabe (grande demais); o cacto cabe", () => {
    expect(assemble({ ...on("desk_120", extra("planta", { superficie: "prateleira" })), prateleira: {} }).extras[0]?.blocker).toBe(
      "grande",
    );
    const cactus = extra("planta", { variante: "cacto", superficie: "prateleira" });
    expect(assemble({ ...on("desk_120", cactus), prateleira: {} }).extras[0]?.blocker).toBeNull();
  });

  it("o marcador visita mesa, prateleira, chão e parede; com tudo cheio, fica preenchido", () => {
    const withShelf = assemble({ ...on("desk_120", extra("luminaria")), prateleira: {} });
    expect(withShelf.slotAnchors.extra.position[1]).toBeGreaterThan(1.4);
    expect(withShelf.extrasFull).toBe(false);
    const twelve = assemble(on("desk_160", ...many(7, "luminaria"), ...many(5, "headset")));
    expect(twelve.extrasFull).toBe(true);
  });
});
