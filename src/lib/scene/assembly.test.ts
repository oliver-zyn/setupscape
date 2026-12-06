import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { CATEGORIES, type CategoryId } from "@/lib/catalog/categories";
import { monitorScale } from "@/lib/catalog/models3d";
import { SCALE_MAX, SCALE_MIN, type ModelCategory } from "@/lib/models/contract";
import { parseModelManifest, type ModelEntry, type ModelManifest } from "@/lib/models/manifest";
import { DESK_LAYOUTS, DESK_MODEL_IDS, DESK_TOP_Y, type DeskModelId } from "./desks";
import { itemBox as itemBoxOf } from "./framing-subject";
import {
  DESK_ANCHORS,
  ROOM,
  type Vec3,
} from "./anchors";
import {
  assembleScene,
  DESK_EXTRA_GAP,
  GPU_ROTATION_Y,
  GPU_SOCKET,
  KEYBOARD_MOUSE_GAP,
  MONITOR_ARM_KEY,
  MONITOR_GAP,
  PC_MONITOR_GAP,
  sizeOf,
  type AssembledItem,
  type AssembledScene,
  type BoxBody,
  type ItemBody,
  type ModelBody,
  type ProductLookup,
} from "./assembly";
import { PC_LEG_GAP } from "./assembly-pc";
import { createEmptyScene, type Scene, type SceneItem } from "./schema";

type Dimensions = ModelEntry["dimensions_m"];

function model(
  id: string,
  category: ModelCategory,
  dimensions_m: Dimensions,
  params: Partial<ModelEntry["params"]> = {},
  sockets: string[] = [],
): ModelEntry {
  return {
    id,
    file: `${id}.glb`,
    category,
    triangles: 100,
    size_kb: 5,
    dimensions_m,
    params: { color: true, scale_axes: [], parts: [], ...params },
    sockets,
  };
}

/** Medidas do `public/models/manifest.json` atual. */
const MODELS = {
  case: model(
    "pc_case_mid",
    "pc_case",
    { x: 0.21, y: 0.45, z: 0.45 },
    { scale_axes: ["x", "y", "z"], parts: ["part_glass_panel", "part_side_panel"] },
    [GPU_SOCKET],
  ),
  gpu: model("gpu_3fan", "gpu", { x: 0.3, y: 0.051, z: 0.121 }, { scale_axes: ["x"] }),
  monitor: model(
    "monitor_27_flat",
    "monitor",
    { x: 0.615, y: 0.466, z: 0.19 },
    { scale_axes: ["x", "y"], parts: ["part_stand"] },
  ),
  keyboard: model("keyboard_full", "keyboard", { x: 0.44, y: 0.027, z: 0.13 }, { scale_axes: ["x"] }),
  mouse: model("mouse_basic", "mouse", { x: 0.065, y: 0.04, z: 0.125 }, { scale_axes: ["x", "y", "z"] }),
  chair: model("chair_gaming", "chair", { x: 0.665, y: 1.247, z: 0.701 }, { scale_axes: ["x"] }),
  headset: model(
    "headset_basic",
    "headset",
    { x: 0.191, y: 0.2, z: 0.159 },
    { scale_axes: ["x"], parts: ["part_mic"] },
  ),
  lamp: model("lamp_desk", "lamp", { x: 0.197, y: 0.45, z: 0.155 }),
  plant: model("plant_small", "plant", { x: 0.24, y: 0.241, z: 0.245 }, { scale_axes: ["x", "y", "z"] }),
  poster: model("poster_frame", "poster", { x: 0.3, y: 0.42, z: 0.02 }),
  noColor: model("chair_plain", "chair", { x: 0.6, y: 1.2, z: 0.6 }, { color: false }),
  caseWithoutSocket: model("pc_case_open", "pc_case", { x: 0.2, y: 0.4, z: 0.4 }),
} as const;

const MANIFEST: ModelManifest = { version: 1, models: Object.values(MODELS) };

function product(
  id: string,
  categoria: CategoryId,
  modelo_3d_id: string | null,
  params_3d: PublicProduct["params_3d"] = {},
): PublicProduct {
  return { id, categoria, nome: id, marca: "Marca", specs: {}, modelo_3d_id, params_3d };
}

const PRODUCTS = {
  case: product("gabinete", "pc_case", "pc_case_mid", {
    cor: "#111111",
    escala: { x: 1.1, y: 1.2, z: 0.9 },
    partes: { part_glass_panel: true },
  }),
  caseSolid: product("gabinete-fechado", "pc_case", "pc_case_mid", {
    partes: { part_glass_panel: false },
  }),
  caseNoSocket: product("gabinete-aberto", "pc_case", "pc_case_open"),
  caseNoModel: product("gabinete-sem-modelo", "pc_case", null),
  gpu: product("gpu", "gpu", "gpu_3fan", { cor: "#222222", escala: { x: 1.2 } }),
  gpuNoModel: product("gpu-sem-modelo", "gpu", null, { escala: { x: 0.8 } }),
  monitor: product("monitor-27", "monitor", "monitor_27_flat"),
  monitor32: product("monitor-32", "monitor", "monitor_27_flat", { escala: { x: 1.19, y: 1.19 } }),
  monitor34: product("monitor-34", "monitor", "monitor_27_flat", { escala: { x: 1.3, y: 1.1 } }),
  monitorNoModel: product("monitor-sem-modelo", "monitor", null),
  keyboard: product("teclado", "keyboard", "keyboard_full", { escala: { x: 0.82 } }),
  mouse: product("mouse", "mouse", "mouse_basic"),
  chair: product("cadeira", "chair", "chair_gaming", { cor: "#333333" }),
  chairNoColor: product("cadeira-lisa", "chair", "chair_plain", { cor: "#333333" }),
  headset: product("headset", "headset", "headset_basic", { partes: { part_mic: false } }),
  lamp: product("luminaria", "lamp", "lamp_desk"),
  plant: product("planta", "plant", "plant_small", { escala: { x: 1.4, y: 1.4, z: 1.4 } }),
  poster: product("poster", "poster", "poster_frame"),
  posterNoModel: product("poster-sem-modelo", "poster", null),
  cpu: product("cpu", "cpu", null),
} as const;

const ALL_PRODUCTS = new Map(Object.values(PRODUCTS).map((item) => [item.id, item]));
const lookupAll = (id: string) => ALL_PRODUCTS.get(id);

function sceneWith(...itens: SceneItem[]): Scene {
  return { ...createEmptyScene(), itens };
}

function assemble(scene: Scene, manifest: ModelManifest | null = MANIFEST): AssembledScene {
  return assembleScene(scene, lookupAll, manifest);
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

const pc = (produto_id: string, config: Extract<SceneItem, { slot: "pc" }>["config"] = {}) =>
  ({ slot: "pc", produto_id, config }) as const satisfies SceneItem;
/** Um monitor em paisagem, ou dois iguais lado a lado. */
const monitor = (produto_id: string, quantidade: 1 | 2 = 1): SceneItem[] =>
  Array.from({ length: quantidade }, () => ({ slot: "monitor", produto_id, orientacao: "paisagem" }));
const extra = (produto_id: string, cor?: string): SceneItem =>
  cor ? { slot: "extra", produto_id, cor } : { slot: "extra", produto_id };

describe("assembleScene: cena vazia e peças que faltam", () => {
  it("não desenha nada numa cena vazia", () => {
    const assembled = assemble(createEmptyScene());
    expect(assembled.items).toEqual([]);
    expect(assembled.usedExtraSurfaces.size).toBe(0);
    expect(assembled.monitorTop).toBeNull();
    expect(assembled.pcTop).toBeNull();
  });

  it("não desenha peça ainda não carregada no lookup", () => {
    const scene = sceneWith(
      pc("gabinete", { gpu: "gpu" }),
      ...monitor("monitor-27"),
      { slot: "teclado", produto_id: "teclado" },
      { slot: "mouse", produto_id: "mouse" },
      { slot: "cadeira", produto_id: "cadeira" },
      extra("luminaria"),
    );
    const assembled = assembleScene(scene, () => undefined, MANIFEST);
    expect(assembled.items).toEqual([]);
    expect(assembled.usedExtraSurfaces.size).toBe(0);
    expect(assembled.monitorTop).toBeNull();
  });

  it("não desenha peça de outra categoria no slot", () => {
    const scene = sceneWith(
      pc("monitor-27"),
      ...monitor("teclado"),
      { slot: "teclado", produto_id: "mouse" },
      { slot: "cadeira", produto_id: "cpu" },
    );
    expect(assemble(scene).items).toEqual([]);
  });

  it("não desenha extra de categoria que não é extra", () => {
    const assembled = assemble(sceneWith(extra("gpu"), extra("teclado")));
    expect(assembled.items).toEqual([]);
    expect(assembled.usedExtraSurfaces.size).toBe(0);
  });

  it("desenha só as peças carregadas, sem quebrar pelas outras", () => {
    const scene = sceneWith(...monitor("monitor-27"), extra("luminaria"), extra("planta"));
    const loaded = new Map([PRODUCTS.monitor, PRODUCTS.plant].map((item) => [item.id, item]));
    const assembled = assembleScene(scene, (id) => loaded.get(id), MANIFEST);
    expect(assembled.items.map((item) => item.key)).toEqual(["monitor-0", "extra-planta"]);
    expect([...assembled.usedExtraSurfaces]).toEqual(["floor"]);
  });
});

describe("assembleScene: modelo ou caixa genérica", () => {
  it("usa o modelo do manifesto com cor, escala e partes resolvidas", () => {
    const body = asModel(
      itemByKey(assemble(sceneWith({ slot: "extra", produto_id: "headset" })), "extra-headset").body,
    );
    expect(body.model).toBe(MODELS.headset);
    expect(body.color).toBeUndefined();
    expect(body.scale).toEqual([1, 1, 1]);
    expect(body.parts).toEqual({ part_mic: false });
    expect(body.attachments).toEqual([]);
  });

  it("sem manifesto, desenha tudo em caixas na cor da categoria", () => {
    const scene = sceneWith(
      pc("gabinete", { gpu: "gpu", cor: "#abcdef" }),
      ...monitor("monitor-27"),
      { slot: "teclado", produto_id: "teclado" },
      { slot: "mouse", produto_id: "mouse" },
      { slot: "cadeira", produto_id: "cadeira", cor: "#abcdef" },
      extra("luminaria"),
      extra("planta"),
      extra("poster"),
    );
    const assembled = assemble(scene, null);
    expect(assembled.items).toHaveLength(8);
    const expected: Record<string, CategoryId> = {
      pc: "pc_case",
      "monitor-0": "monitor",
      teclado: "keyboard",
      mouse: "mouse",
      cadeira: "chair",
      "extra-luminaria": "lamp",
      "extra-planta": "plant",
      "extra-poster": "poster",
    };
    for (const item of assembled.items) {
      const categoria = expected[item.key];
      expect(categoria, item.key).toBeDefined();
      expect(asBox(item.body).color).toBe(CATEGORIES[categoria ?? "cpu"].boxColor);
    }
  });

  it("usa a caixa quando o modelo não está no manifesto", () => {
    const manifest: ModelManifest = {
      version: 1,
      models: MANIFEST.models.filter((entry) => entry.id !== "monitor_27_flat"),
    };
    const body = asBox(itemByKey(assemble(sceneWith(...monitor("monitor-27")), manifest), "monitor-0").body);
    expect(body.color).toBe(CATEGORIES.monitor.boxColor);
  });

  it("usa a caixa para peça sem modelo_3d_id", () => {
    const body = asBox(itemByKey(assemble(sceneWith(...monitor("monitor-sem-modelo"))), "monitor-0").body);
    expect(body.color).toBe(CATEGORIES.monitor.boxColor);
    expect(body.size[0]).toBeCloseTo(0.615, 6);
  });

  it("usa a caixa quando o modelo é de outra categoria", () => {
    const wrong = product("teclado-errado", "keyboard", "monitor_27_flat");
    const assembled = assembleScene(
      sceneWith({ slot: "teclado", produto_id: wrong.id }),
      (id) => (id === wrong.id ? wrong : undefined),
      MANIFEST,
    );
    expect(asBox(itemByKey(assembled, "teclado").body).color).toBe(CATEGORIES.keyboard.boxColor);
  });

  it("apoia a caixa na origem e guarda a do modelo como substituta", () => {
    const body = asModel(itemByKey(assemble(sceneWith(...monitor("monitor-27"))), "monitor-0").body);
    const { size, center } = body.fallback;
    expect(center).toEqual([0, size[1] / 2, 0]);
    expect(body.fallback.color).toBe(CATEGORIES.monitor.boxColor);
  });

  it("aplica a escala do catálogo também na caixa", () => {
    const noModel = product("monitor-largo", "monitor", null, { escala: { x: 1.5 } });
    const assembled = assembleScene(sceneWith(...monitor(noModel.id)), () => noModel, MANIFEST);
    const box = asBox(itemByKey(assembled, "monitor-0").body);
    expect(box.size[0]).toBeCloseTo(0.615 * 1.5, 6);
    expect(box.size[1]).toBeCloseTo(0.466, 6);
  });

  it("prende a escala fora da faixa entre os limites do contrato", () => {
    const huge = product("teclado-enorme", "keyboard", "keyboard_full", { escala: { x: 10 } });
    const tiny = product("teclado-mini", "keyboard", null, { escala: { x: 0.01, y: Number.NaN } });
    const lookup = (id: string) => [huge, tiny].find((item) => item.id === id);
    const model = asModel(
      itemByKey(assembleScene(sceneWith({ slot: "teclado", produto_id: huge.id }), lookup, MANIFEST), "teclado").body,
    );
    expect(model.scale).toEqual([SCALE_MAX, 1, 1]);
    const box = asBox(
      itemByKey(assembleScene(sceneWith({ slot: "teclado", produto_id: tiny.id }), lookup, MANIFEST), "teclado").body,
    );
    expect(box.size[0]).toBeCloseTo(0.44 * SCALE_MIN, 6);
    expect(box.size[1]).toBeCloseTo(0.03, 6);
  });

  it("escala o modelo só nos eixos de scale_axes", () => {
    const body = asModel(itemByKey(assemble(sceneWith(...monitor("monitor-34"))), "monitor-0").body);
    expect(body.scale).toEqual([1.3, 1.1, 1]);
  });
});

describe("assembleScene: cor", () => {
  it("usa a cor escolhida na cena acima da cor do catálogo", () => {
    const chosen = assemble(sceneWith({ slot: "cadeira", produto_id: "cadeira", cor: "#ff0000" }));
    expect(asModel(itemByKey(chosen, "cadeira").body).color).toBe("#ff0000");
    const catalog = assemble(sceneWith({ slot: "cadeira", produto_id: "cadeira" }));
    expect(asModel(itemByKey(catalog, "cadeira").body).color).toBe("#333333");
  });

  it("não pinta modelo sem paint_main", () => {
    const scene = sceneWith({ slot: "cadeira", produto_id: "cadeira-lisa", cor: "#ff0000" });
    expect(asModel(itemByKey(assemble(scene), "cadeira").body).color).toBeUndefined();
  });

  it("pinta o extra com a cor dele na cena", () => {
    const body = asModel(itemByKey(assemble(sceneWith(extra("luminaria", "#00ff00"))), "extra-luminaria").body);
    expect(body.color).toBe("#00ff00");
  });
});

describe("assembleScene: PC", () => {
  it("põe o gabinete no socket_pc, espelhado em X, com a cor do config", () => {
    const item = itemByKey(assemble(sceneWith(pc("gabinete", { cor: "#abcdef" }))), "pc");
    expect(item.position).toEqual(DESK_ANCHORS.desk_120.pc.position);
    expect(item.rotationY).toBe(0);
    expect(item.mirrorX).toBe(true);
    const body = asModel(item.body);
    expect(body.model).toBe(MODELS.case);
    expect(body.color).toBe("#abcdef");
    expect(body.scale).toEqual([1.1, 1.2, 0.9]);
  });

  it("usa a cor do catálogo sem cor no config", () => {
    const body = asModel(itemByKey(assemble(sceneWith(pc("gabinete"))), "pc").body);
    expect(body.color).toBe("#111111");
  });

  it("mostra o vidro ou a tampa sólida, nunca os dois", () => {
    const glass = asModel(itemByKey(assemble(sceneWith(pc("gabinete"))), "pc").body);
    expect(glass.parts).toEqual({ part_glass_panel: true, part_side_panel: false });
    const solid = asModel(itemByKey(assemble(sceneWith(pc("gabinete-fechado"))), "pc").body);
    expect(solid.parts).toEqual({ part_glass_panel: false, part_side_panel: true });
    const noParts = asModel(itemByKey(assemble(sceneWith(pc("gabinete-aberto"))), "pc").body);
    expect(noParts.parts).toEqual({});
  });

  it("mostra o vidro quando o catálogo não diz nada das partes", () => {
    const plain = product("gabinete-padrao", "pc_case", "pc_case_mid");
    const assembled = assembleScene(sceneWith(pc(plain.id)), () => plain, MANIFEST);
    expect(asModel(itemByKey(assembled, "pc").body).parts).toEqual({
      part_glass_panel: true,
      part_side_panel: false,
    });
  });

  it("com vidro e tampa sólida no catálogo, mostra só o vidro", () => {
    const both = product("gabinete-duplo", "pc_case", "pc_case_mid", {
      partes: { part_glass_panel: true, part_side_panel: true },
    });
    const assembled = assembleScene(sceneWith(pc(both.id)), () => both, MANIFEST);
    expect(asModel(itemByKey(assembled, "pc").body).parts).toEqual({
      part_glass_panel: true,
      part_side_panel: false,
    });
  });

  it("sem vidro, mostra a tampa sólida mesmo que o catálogo a esconda", () => {
    const open = product("gabinete-sem-lateral", "pc_case", "pc_case_mid", {
      partes: { part_glass_panel: false, part_side_panel: false },
    });
    const assembled = assembleScene(sceneWith(pc(open.id)), () => open, MANIFEST);
    expect(asModel(itemByKey(assembled, "pc").body).parts).toEqual({
      part_glass_panel: false,
      part_side_panel: true,
    });
  });

  it("prende a GPU no socket_gpu, girada -90° em Y, com a escala dela e não a do gabinete", () => {
    const body = asModel(itemByKey(assemble(sceneWith(pc("gabinete", { gpu: "gpu" }))), "pc").body);
    expect(body.attachments).toHaveLength(1);
    const [gpu] = body.attachments;
    expect(gpu?.socket).toBe(GPU_SOCKET);
    expect(gpu?.rotationY).toBe(GPU_ROTATION_Y);
    expect(GPU_ROTATION_Y).toBeCloseTo(-Math.PI / 2, 10);
    const gpuBody = asModel(gpu?.body ?? body);
    expect(gpuBody.model).toBe(MODELS.gpu);
    expect(gpuBody.scale).toEqual([1.2, 1, 1]);
    expect(gpuBody.color).toBe("#222222");
  });

  it("desenha a GPU sem modelo como caixa a partir do suporte traseiro", () => {
    const body = asModel(itemByKey(assemble(sceneWith(pc("gabinete", { gpu: "gpu-sem-modelo" }))), "pc").body);
    const box = asBox(body.attachments[0]?.body ?? body);
    expect(box.color).toBe(CATEGORIES.gpu.boxColor);
    expect(box.size[0]).toBeCloseTo(0.3 * 0.8, 6);
    expect(box.center).toEqual([box.size[0] / 2, box.size[1] / 2, 0]);
  });

  it("não prende GPU quando o gabinete é caixa, não tem socket_gpu ou a GPU não carregou", () => {
    const boxCase = itemByKey(assemble(sceneWith(pc("gabinete-sem-modelo", { gpu: "gpu" }))), "pc");
    expect(boxCase.body.kind).toBe("box");
    expect(boxCase.mirrorX).toBe(true);

    const noSocket = asModel(itemByKey(assemble(sceneWith(pc("gabinete-aberto", { gpu: "gpu" }))), "pc").body);
    expect(noSocket.attachments).toEqual([]);

    const missingGpu = asModel(itemByKey(assemble(sceneWith(pc("gabinete", { gpu: "gpu-x" }))), "pc").body);
    expect(missingGpu.attachments).toEqual([]);

    const wrongGpu = asModel(itemByKey(assemble(sceneWith(pc("gabinete", { gpu: "monitor-27" }))), "pc").body);
    expect(wrongGpu.attachments).toEqual([]);
  });

  it("não quebra com GPU no config e o gabinete fora do lookup", () => {
    const loaded = new Map([[PRODUCTS.gpu.id, PRODUCTS.gpu]]);
    const assembled = assembleScene(sceneWith(pc("gabinete", { gpu: "gpu" })), (id) => loaded.get(id), MANIFEST);
    expect(assembled.items).toEqual([]);
  });
});

describe("assembleScene: gabinete na mesa ou no chão", () => {
  const DESK_PC = DESK_ANCHORS.desk_120.pc;
  /** Face esquerda do gabinete de 0,21 m no socket_pc. */
  const CASE_LEFT = 0.45 - 0.21 / 2;

  function pcWith(itens: SceneItem[], extra: PublicProduct[] = []): AssembledItem {
    const byId = new Map(extra.map((item) => [item.id, item]));
    const lookup = (id: string) => byId.get(id) ?? lookupAll(id);
    return itemByKey(assembleScene(sceneWith(...itens), lookup, MANIFEST), "pc");
  }

  const monitorScaled = (scaleX: number, modelId: string | null = "monitor_27_flat") =>
    product(`monitor-${modelId ?? "caixa"}-${scaleX}`, "monitor", modelId, { escala: { x: scaleX } });
  const caseScaled = (scaleX: number, modelId: string | null = "pc_case_mid") =>
    product(`gabinete-${modelId ?? "caixa"}-${scaleX}`, "pc_case", modelId, { escala: { x: scaleX } });

  it("fica no socket_pc sem monitor", () => {
    expect(pcWith([pc("gabinete", { gpu: "gpu" })]).position).toEqual(DESK_PC.position);
  });

  it("fica no socket_pc ao lado de um 27\", com folga de 1 cm ou mais", () => {
    const drawn = pcWith([pc("gabinete-fechado"), ...monitor("monitor-27")]);
    expect(drawn.position).toEqual(DESK_PC.position);
    expect(CASE_LEFT - 0.615 / 2).toBeGreaterThanOrEqual(PC_MONITOR_GAP);
  });

  it.each([
    ["um 32\"", monitor("monitor-32")],
    ["um 34\"", monitor("monitor-34")],
    ["dois 27\"", monitor("monitor-27", 2)],
  ])("desce para o chão, embaixo da mesa, com %s", (_label, monitorItems) => {
    const drawn = pcWith([pc("gabinete-fechado", { gpu: "gpu" }), ...monitorItems]);
    expect(drawn.position).toEqual(DESK_ANCHORS.desk_120.pcFloor.position);
    expectPosition(drawn.position, [0.4, 0, -0.05]);
    expect(drawn.rotationY).toBe(0);
    expect(drawn.mirrorX).toBe(true);
  });

  it("leva a GPU junto para o chão, no mesmo encaixe e com o mesmo giro", () => {
    const onDesk = pcWith([pc("gabinete", { gpu: "gpu" })]);
    const onFloor = pcWith([pc("gabinete", { gpu: "gpu" }), ...monitor("monitor-27", 2)]);
    expect(onFloor.body).toEqual(onDesk.body);
    expect(asModel(onFloor.body).attachments.map((item) => [item.socket, item.rotationY])).toEqual([
      [GPU_SOCKET, GPU_ROTATION_Y],
    ]);
  });

  it("respeita 1 cm de folga: monitor de escala 1,08 deixa o gabinete na mesa, 1,09 não", () => {
    const fits = monitorScaled(1.08);
    const tooWide = monitorScaled(1.09);
    expect(CASE_LEFT - (0.615 * 1.08) / 2).toBeGreaterThanOrEqual(PC_MONITOR_GAP);
    expect(CASE_LEFT - (0.615 * 1.09) / 2).toBeLessThan(PC_MONITOR_GAP);
    expect(pcWith([pc("gabinete-fechado"), ...monitor(fits.id)], [fits]).position).toEqual(DESK_PC.position);
    expect(pcWith([pc("gabinete-fechado"), ...monitor(tooWide.id)], [tooWide]).position).toEqual(
      DESK_ANCHORS.desk_120.pcFloor.position,
    );
  });

  it("usa a largura escalada do gabinete", () => {
    const narrow = caseScaled(0.8);
    const wide = caseScaled(1.3);
    const monitor115 = monitorScaled(1.15);
    // 0,168 m de largura: a face esquerda vai para 0,366 e cabe ao lado do monitor de 1,15.
    expect(pcWith([pc(narrow.id), ...monitor(monitor115.id)], [narrow, monitor115]).position).toEqual(
      DESK_PC.position,
    );
    expect(pcWith([pc("gabinete-fechado"), ...monitor(monitor115.id)], [monitor115]).position).toEqual(
      DESK_ANCHORS.desk_120.pcFloor.position,
    );
    // 0,273 m de largura: não cabe nem ao lado do 27" e, no chão, anda para a esquerda até ficar longe da perna.
    expectPosition(pcWith([pc(wide.id), ...monitor("monitor-27")], [wide]).position, [
      0.525 - PC_LEG_GAP - (0.21 * 1.3) / 2,
      0,
      -0.05,
    ]);
  });

  it("no chão, o gabinete mais largo que o lugar do contrato anda para a esquerda, longe da perna", () => {
    // 0,231 m de largura (escala 1,1): a face direita ficaria a 0,95 cm da perna em x = 0,40.
    const drawn = pcWith([pc("gabinete"), ...monitor("monitor-27", 2)]);
    expectPosition(drawn.position, [0.525 - PC_LEG_GAP - (0.21 * 1.1) / 2, 0, -0.05]);
  });

  it("usa a largura da caixa do monitor sem modelo", () => {
    const wideBox = monitorScaled(1.19, null);
    expect(pcWith([pc("gabinete-fechado"), ...monitor("monitor-sem-modelo")]).position).toEqual(DESK_PC.position);
    expect(pcWith([pc("gabinete-fechado"), ...monitor(wideBox.id)], [wideBox]).position).toEqual(
      DESK_ANCHORS.desk_120.pcFloor.position,
    );
  });

  it("usa a largura da caixa do gabinete sem modelo", () => {
    const wideBox = caseScaled(1.3, null);
    expect(pcWith([pc("gabinete-sem-modelo"), ...monitor("monitor-27")]).position).toEqual(DESK_PC.position);
    expectPosition(pcWith([pc(wideBox.id), ...monitor("monitor-27")], [wideBox]).position, [
      0.525 - PC_LEG_GAP - (0.21 * 1.3) / 2,
      0,
      -0.05,
    ]);
  });

  it("informa o topo do gabinete desenhado, na mesa ou no chão", () => {
    const onDesk = assemble(sceneWith(pc("gabinete")));
    expect(onDesk.pcTop).toBeCloseTo(DESK_TOP_Y + 0.45 * 1.2, 6);
    const onFloor = assemble(sceneWith(pc("gabinete-fechado"), ...monitor("monitor-27", 2)));
    expect(onFloor.pcTop).toBeCloseTo(0.45, 6);
    const boxed = assemble(sceneWith(pc("gabinete-sem-modelo")));
    expect(boxed.pcTop).toBeCloseTo(DESK_TOP_Y + 0.45, 6);
  });

  it("não espera o monitor carregar: sem monitor desenhado, fica na mesa", () => {
    const loaded = new Map([[PRODUCTS.case.id, PRODUCTS.case]]);
    const assembled = assembleScene(
      sceneWith(pc("gabinete"), ...monitor("monitor-27", 2)),
      (id) => loaded.get(id),
      MANIFEST,
    );
    expect(itemByKey(assembled, "pc").position).toEqual(DESK_PC.position);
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
    const onDesk = assemble(sceneWith(pc("gabinete"), ...monitor("monitor-27")));
    expect(onDesk.slotAnchors.pc).toBe(DESK_ANCHORS.desk_120.pc);
    const onFloor = assemble(sceneWith(pc("gabinete-fechado"), ...monitor("monitor-27", 2)));
    expect(onFloor.slotAnchors.pc).toBe(DESK_ANCHORS.desk_120.pcFloor);
    expect(itemByKey(onFloor, "pc").position).toEqual(onFloor.slotAnchors.pc.position);
    // O mais largo anda para a esquerda no chão: o marcador vai junto.
    const wider = assemble(sceneWith(pc("gabinete"), ...monitor("monitor-27", 2)));
    expect(wider.slotAnchors.pc.surface).toBe("floor");
    expect(itemByKey(wider, "pc").position).toEqual(wider.slotAnchors.pc.position);
  });

  it("sem PC escolhido, aponta onde o gabinete padrão entraria", () => {
    expect(assemble(sceneWith(...monitor("monitor-27"))).slotAnchors.pc).toBe(DESK_ANCHORS.desk_120.pc);
    expect(assemble(sceneWith(...monitor("monitor-32"))).slotAnchors.pc).toBe(DESK_ANCHORS.desk_120.pcFloor);
    expect(assemble(sceneWith(...monitor("monitor-27", 2))).slotAnchors.pc).toBe(DESK_ANCHORS.desk_120.pcFloor);
  });

  it("aponta o encaixe da mesa que o próximo extra usaria", () => {
    expect(assemble(sceneWith(...monitor("monitor-27"))).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extras.desk);
    expect(assemble(sceneWith(...monitor("monitor-34"))).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extraFront);
    expect(assemble(sceneWith(...monitor("monitor-27", 2))).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extraFront);
  });

  it("visita primeiro as superfícies vazias (mesa, chão, parede); com todas usadas, o próximo encaixe livre", () => {
    const assembledWith = (...itens: SceneItem[]) => assemble(sceneWith(...itens));
    expect(assembledWith(extra("luminaria")).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extras.floor);
    expect(assembledWith(extra("planta")).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extras.desk);
    expect(assembledWith(extra("planta"), ...monitor("monitor-34")).slotAnchors.extra).toBe(
      DESK_ANCHORS.desk_120.extraFront,
    );
    expect(assembledWith(extra("luminaria"), extra("planta")).slotAnchors.extra).toBe(DESK_ANCHORS.desk_120.extras.wall);
    const full = assembledWith(extra("poster"), extra("planta"), extra("headset"));
    // Sem monitor, a mesa ainda tem lugar à direita do headset: o marcador vai para lá.
    expect(full.slotAnchors.extra.surface).toBe("desk");
    expect(full.slotAnchors.extra.position[0]).toBeGreaterThan(DESK_ANCHORS.desk_120.extras.desk.position[0]);
    expect(full.extrasFull).toBe(false);
  });

  it("marca o slot de cada peça desenhada", () => {
    const assembled = assemble(
      sceneWith(pc("gabinete"), ...monitor("monitor-27", 2), { slot: "mouse", produto_id: "mouse" }, extra("poster")),
    );
    expect(assembled.items.map((item) => [item.key, item.slot])).toEqual([
      ["pc", "pc"],
      ["monitor-0", "monitor"],
      ["monitor-1", "monitor"],
      ["mouse", "mouse"],
      ["extra-poster", "extra"],
    ]);
  });
});

describe("assembleScene: monitor", () => {
  it("põe um monitor no socket_monitor", () => {
    const assembled = assemble(sceneWith(...monitor("monitor-27")));
    const item = itemByKey(assembled, "monitor-0");
    expect(item.position).toEqual(DESK_ANCHORS.desk_120.monitor.position);
    expect(item.mirrorX).toBe(false);
    expect(assembled.items).toHaveLength(1);
  });

  it("põe dois monitores lado a lado, centrados no encaixe, com folga pequena", () => {
    const assembled = assemble(sceneWith(...monitor("monitor-34", 2)));
    const left = itemByKey(assembled, "monitor-0");
    const right = itemByKey(assembled, "monitor-1");
    const width = 0.615 * 1.3;
    const [x, y, z] = DESK_ANCHORS.desk_120.monitor.position;
    expectPosition(left.position, [x - (width + MONITOR_GAP) / 2, y, z]);
    expectPosition(right.position, [x + (width + MONITOR_GAP) / 2, y, z]);
    const gap = right.position[0] - width / 2 - (left.position[0] + width / 2);
    expect(gap).toBeCloseTo(MONITOR_GAP, 6);
    expect(gap).toBeLessThanOrEqual(0.05);
  });

  it("informa o topo do monitor para o rótulo", () => {
    const top = assemble(sceneWith(...monitor("monitor-34"))).monitorTop;
    expect(top).toBeCloseTo(DESK_ANCHORS.desk_120.monitor.position[1] + 0.466 * 1.1, 6);
  });
});

describe("assembleScene: teclado, mouse e cadeira", () => {
  it("põe teclado e cadeira no encaixe e o mouse à direita do teclado; só a cadeira gira 180°", () => {
    const assembled = assemble(
      sceneWith(
        { slot: "teclado", produto_id: "teclado" },
        { slot: "mouse", produto_id: "mouse" },
        { slot: "cadeira", produto_id: "cadeira" },
      ),
    );
    for (const slot of ["teclado", "mouse", "cadeira"] as const) {
      const item = itemByKey(assembled, slot);
      expect(item.rotationY).toBe(slot === "cadeira" ? Math.PI : 0);
      expect(item.mirrorX).toBe(false);
    }
    expect(itemByKey(assembled, "teclado").position).toEqual(DESK_ANCHORS.desk_120.keyboard.position);
    expect(itemByKey(assembled, "cadeira").position).toEqual(DESK_ANCHORS.desk_120.cadeira.position);
    expect(asModel(itemByKey(assembled, "teclado").body).scale).toEqual([0.82, 1, 1]);
    // Teclado de 0,82 × 0,44 m: o mouse chega mais perto, com a folga do teclado completo.
    const keyboardRight = -0.08 + (0.44 * 0.82) / 2;
    expectPosition(itemByKey(assembled, "mouse").position, [
      keyboardRight + KEYBOARD_MOUSE_GAP + 0.065 / 2,
      0.75,
      0.15,
    ]);
    expect(assembled.slotAnchors.mouse.position).toEqual(itemByKey(assembled, "mouse").position);
  });

  it("com o teclado completo, o mouse fica no socket_mouse", () => {
    const full = product("teclado-completo", "keyboard", "keyboard_full");
    const assembled = assembleScene(
      sceneWith({ slot: "teclado", produto_id: full.id }, { slot: "mouse", produto_id: "mouse" }),
      lookupOf(full, PRODUCTS.mouse),
      MANIFEST,
    );
    expect(itemByKey(assembled, "mouse").position).toEqual(DESK_ANCHORS.desk_120.mouse.position);
    expect(assembled.slotAnchors.mouse).toBe(DESK_ANCHORS.desk_120.mouse);
  });
});

describe("assembleScene: extras por superfície", () => {
  it("põe cada extra na sua superfície, seja qual for a ordem na cena", () => {
    const assembled = assemble(sceneWith(extra("poster"), extra("planta"), extra("luminaria")));
    expect(assembled.items.map((item) => item.key)).toEqual([
      "extra-luminaria",
      "extra-planta",
      "extra-poster",
    ]);
    expect(itemByKey(assembled, "extra-luminaria").position).toEqual(DESK_ANCHORS.desk_120.extras.desk.position);
    expectPosition(itemByKey(assembled, "extra-planta").position, [0.85, 0, -0.1]);
    expect(new Set(assembled.usedExtraSurfaces)).toEqual(new Set(["desk", "floor", "wall"]));
  });

  it("afasta o pôster da parede metade da profundidade do modelo", () => {
    const poster = itemByKey(assemble(sceneWith(extra("poster"))), "extra-poster");
    expectPosition(poster.position, [-0.5, 1.3, ROOM.backWallZ + 0.02 / 2]);
    expect(poster.rotationY).toBe(0);
  });

  it("afasta o pôster sem modelo metade da profundidade da caixa", () => {
    const poster = itemByKey(assemble(sceneWith(extra("poster-sem-modelo"))), "extra-poster-sem-modelo");
    const box = asBox(poster.body);
    expect(box.color).toBe(CATEGORIES.poster.boxColor);
    expect(poster.position[2]).toBeCloseTo(ROOM.backWallZ + box.size[2] / 2, 6);
    expect(box.center[2]).toBe(0);
  });

  it("desenha todos os extras da mesma superfície: o 1º no lugar de sempre, o seguinte ao lado", () => {
    const assembled = assemble(sceneWith(extra("luminaria"), extra("planta"), extra("headset")));
    expect(assembled.items.map((item) => item.key)).toEqual(["extra-luminaria", "extra-headset", "extra-planta"]);
    expect(itemByKey(assembled, "extra-luminaria").position).toEqual(DESK_ANCHORS.desk_120.extras.desk.position);
  });

  it("deixa o extra da mesa no socket_extra sem monitor", () => {
    const lamp = itemByKey(assemble(sceneWith(extra("luminaria"))), "extra-luminaria");
    expect(lamp.position).toEqual(DESK_ANCHORS.desk_120.extras.desk.position);
  });

  it("deixa a luminária no socket_extra ao lado do 27\" e do 32\"", () => {
    for (const id of ["monitor-27", "monitor-32"]) {
      const lamp = itemByKey(assemble(sceneWith(...monitor(id), extra("luminaria"))), "extra-luminaria");
      expect(lamp.position, id).toEqual(DESK_ANCHORS.desk_120.extras.desk.position);
    }
  });

  it("leva a luminária para a frente com o monitor de 34\"", () => {
    const lamp = itemByKey(
      assemble(sceneWith(extra("luminaria"), ...monitor("monitor-34"))),
      "extra-luminaria",
    );
    expect(lamp.position).toEqual(DESK_ANCHORS.desk_120.extraFront.position);
    expectPosition(lamp.position, [-0.48, 0.75, 0.12]);
  });

  it("leva o extra da mesa para a frente com dois monitores", () => {
    const lamp = itemByKey(assemble(sceneWith(...monitor("monitor-27", 2), extra("luminaria"))), "extra-luminaria");
    expect(lamp.position).toEqual(DESK_ANCHORS.desk_120.extraFront.position);
  });

  it("usa a largura escalada do extra e 1 cm de folga até a borda do monitor", () => {
    const lampRight = DESK_ANCHORS.desk_120.extras.desk.position[0] + 0.197 / 2;
    const limit = (-(lampRight + DESK_EXTRA_GAP) * 2) / 0.615;
    expect(limit).toBeCloseTo(1.208, 2);
    const at = (scaleX: number) => {
      const wide = product(`monitor-${scaleX}`, "monitor", "monitor_27_flat", { escala: { x: scaleX } });
      const lookup = (id: string) => (id === wide.id ? wide : lookupAll(id));
      const assembled = assembleScene(sceneWith(...monitor(wide.id), extra("luminaria")), lookup, MANIFEST);
      return itemByKey(assembled, "extra-luminaria").position;
    };
    expect(at(1.2)).toEqual(DESK_ANCHORS.desk_120.extras.desk.position);
    expect(at(1.21)).toEqual(DESK_ANCHORS.desk_120.extraFront.position);

    const wideHeadset = product("headset-largo", "headset", "headset_basic", { escala: { x: 2 } });
    const lookup = (id: string) => (id === wideHeadset.id ? wideHeadset : lookupAll(id));
    const assembled = assembleScene(sceneWith(...monitor("monitor-27"), extra(wideHeadset.id)), lookup, MANIFEST);
    expect(itemByKey(assembled, "extra-headset-largo").position).toEqual(DESK_ANCHORS.desk_120.extraFront.position);
  });

  it("não muda os encaixes do chão e da parede por causa do monitor", () => {
    const assembled = assemble(sceneWith(...monitor("monitor-34", 2), extra("planta"), extra("poster")));
    expect(itemByKey(assembled, "extra-planta").position).toEqual(DESK_ANCHORS.desk_120.extras.floor.position);
    expect(itemByKey(assembled, "extra-poster").position[0]).toBe(DESK_ANCHORS.desk_120.extras.wall.position[0]);
  });
});

describe("assembleScene: chaves e tamanhos", () => {
  const full = sceneWith(
    pc("gabinete", { gpu: "gpu" }),
    ...monitor("monitor-27", 2),
    { slot: "teclado", produto_id: "teclado" },
    { slot: "mouse", produto_id: "mouse" },
    { slot: "cadeira", produto_id: "cadeira" },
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
      "extra-luminaria",
      "extra-planta",
      "extra-poster",
    ]);
    const recolored = { ...full, mesa: { ...full.mesa, cor: "#000000" } };
    expect(assemble(recolored).items.map((item) => item.key)).toEqual(keys);
  });

  it("não muda a cena de entrada", () => {
    const copy = structuredClone(full);
    assemble(full);
    expect(full).toEqual(copy);
  });

  it("mede o modelo pelas dimensões do manifesto vezes a escala", () => {
    const body = asModel(itemByKey(assemble(sceneWith(extra("planta"))), "extra-planta").body);
    const size = sizeOf(body);
    expect(size[0]).toBeCloseTo(0.24 * 1.4, 6);
    expect(size[1]).toBeCloseTo(0.241 * 1.4, 6);
    expect(size[2]).toBeCloseTo(0.245 * 1.4, 6);
  });
});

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

function lookupOf(...products: PublicProduct[]): ProductLookup {
  const byId = new Map(products.map((item) => [item.id, item]));
  return (id) => byId.get(id);
}

/** Escalas que o catálogo calcula (`monitorScale`) sobre o monitor de 27" 16:9. */
const ULTRAWIDE_34 = monitorScale(34, { width: 21, height: 9 });
const MONITOR_32 = monitorScale(32);

interface SlotCase {
  categoria: CategoryId;
  modelId: string;
  item: (produtoId: string) => SceneItem;
  key: (produtoId: string) => string;
}

const extraKey = (produtoId: string) => `extra-${produtoId}`;

/** Cada lugar onde uma peça é desenhada sozinha, com o modelo real da categoria. */
const SLOT_CASES: readonly SlotCase[] = [
  { categoria: "pc_case", modelId: "pc_case_mid", item: (id) => pc(id), key: () => "pc" },
  { categoria: "monitor", modelId: "monitor_27_flat", item: (id) => ({ slot: "monitor", produto_id: id, orientacao: "paisagem" }), key: () => "monitor-0" },
  {
    categoria: "keyboard",
    modelId: "keyboard_full",
    item: (id) => ({ slot: "teclado", produto_id: id }),
    key: () => "teclado",
  },
  {
    categoria: "mouse",
    modelId: "mouse_basic",
    item: (id) => ({ slot: "mouse", produto_id: id }),
    key: () => "mouse",
  },
  {
    categoria: "chair",
    modelId: "chair_gaming",
    item: (id) => ({ slot: "cadeira", produto_id: id }),
    key: () => "cadeira",
  },
  { categoria: "headset", modelId: "headset_basic", item: extra, key: extraKey },
  { categoria: "lamp", modelId: "lamp_desk", item: extra, key: extraKey },
  { categoria: "plant", modelId: "plant_small", item: extra, key: extraKey },
  { categoria: "poster", modelId: "poster_frame", item: extra, key: extraKey },
];

/** A caixa pode diferir do modelo em 10% ou 1 cm, o que for maior. */
function expectNear(actual: number, expected: number, label: string) {
  expect(Math.abs(actual - expected), label).toBeLessThanOrEqual(Math.max(0.1 * expected, 0.01));
}

describe("assembleScene com o public/models/manifest.json real", () => {
  it.each(SLOT_CASES)(
    "$categoria: desenha o modelo real e, sem modelo, a caixa da categoria no mesmo lugar",
    ({ categoria, modelId, item, key }) => {
      const withModel = product(`${categoria}-com-modelo`, categoria, modelId);
      const withoutModel = product(`${categoria}-sem-modelo`, categoria, null);
      const lookup = lookupOf(withModel, withoutModel);
      const drawnModel = itemByKey(
        assembleScene(sceneWith(item(withModel.id)), lookup, REAL_MANIFEST),
        key(withModel.id),
      );
      const drawnBox = itemByKey(
        assembleScene(sceneWith(item(withoutModel.id)), lookup, REAL_MANIFEST),
        key(withoutModel.id),
      );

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

  it.each(SLOT_CASES)(
    "$categoria: a caixa tem a largura e a altura do modelo real e se apoia na origem",
    ({ categoria, modelId, item, key }) => {
      const noModel = product(`${categoria}-sem-modelo`, categoria, null);
      const assembled = assembleScene(sceneWith(item(noModel.id)), lookupOf(noModel), REAL_MANIFEST);
      const box = asBox(itemByKey(assembled, key(noModel.id)).body);
      const { x, y } = realModel(modelId).dimensions_m;
      expectNear(box.size[0], x, "largura");
      expectNear(box.size[1], y, "altura");
      expect(box.center).toEqual([0, box.size[1] / 2, 0]);
    },
  );

  it("a caixa do pôster tem a profundidade do modelo, para encostar na parede igual", () => {
    const noModel = product("poster-caixa", "poster", null);
    const assembled = assembleScene(sceneWith(extra(noModel.id)), lookupOf(noModel), REAL_MANIFEST);
    expect(asBox(itemByKey(assembled, "extra-poster-caixa").body).size[2]).toBeCloseTo(
      realModel("poster_frame").dimensions_m.z,
      6,
    );
  });

  it("mostra o vidro e esconde a tampa sólida do gabinete real por padrão", () => {
    const plain = product("gabinete-real", "pc_case", "pc_case_mid");
    const body = asModel(
      itemByKey(assembleScene(sceneWith(pc(plain.id)), lookupOf(plain), REAL_MANIFEST), "pc").body,
    );
    expect(body.parts).toEqual({ part_glass_panel: true, part_side_panel: false });
  });
});

describe("assembleScene: PC e GPU, casos de borda", () => {
  it.each(["gpu_2fan", "gpu_3fan"])(
    "prende a %s real no socket_gpu do gabinete real, girada -90° em Y e sem a escala do gabinete",
    (gpuModel) => {
      const tall = product("gabinete-alto", "pc_case", "pc_case_mid", { escala: { x: 1.2, y: 1.3, z: 1.1 } });
      const gpu = product("gpu-real", "gpu", gpuModel);
      const assembled = assembleScene(
        sceneWith(pc(tall.id, { gpu: gpu.id })),
        lookupOf(tall, gpu),
        REAL_MANIFEST,
      );
      expect(assembled.items.map((item) => item.key)).toEqual(["pc"]);
      const drawn = itemByKey(assembled, "pc");
      expect(drawn.mirrorX).toBe(true);
      const body = asModel(drawn.body);
      expect(body.scale).toEqual([1.2, 1.3, 1.1]);
      expect(body.attachments).toHaveLength(1);
      const [attachment] = body.attachments;
      expect(attachment?.socket).toBe("socket_gpu");
      expect(attachment?.rotationY).toBeCloseTo(-Math.PI / 2, 10);
      const gpuBody = asModel(attachment?.body ?? body);
      expect(gpuBody.model.id).toBe(gpuModel);
      expect(gpuBody.scale).toEqual([1, 1, 1]);
    },
  );

  it("desenha a caixa da GPU sem a escala do gabinete", () => {
    const tall = product("gabinete-alto", "pc_case", "pc_case_mid", { escala: { x: 2, y: 2, z: 2 } });
    const gpu = product("gpu-caixa", "gpu", null);
    const body = asModel(
      itemByKey(
        assembleScene(sceneWith(pc(tall.id, { gpu: gpu.id })), lookupOf(tall, gpu), REAL_MANIFEST),
        "pc",
      ).body,
    );
    const box = asBox(body.attachments[0]?.body ?? body);
    expectNear(box.size[0], realModel("gpu_2fan").dimensions_m.x, "comprimento");
    expectNear(box.size[1], realModel("gpu_2fan").dimensions_m.y, "espessura");
    expect(box.center[0]).toBeCloseTo(box.size[0] / 2, 6);
  });

  it("desenha o PC sem GPU só com o gabinete, sem encaixe preso", () => {
    const assembled = assemble(sceneWith(pc("gabinete", { cpu: "cpu" })));
    expect(assembled.items.map((item) => item.key)).toEqual(["pc"]);
    expect(asModel(itemByKey(assembled, "pc").body).attachments).toEqual([]);
  });

  it("com o gabinete em caixa, a GPU não aparece em lugar nenhum", () => {
    for (const manifest of [MANIFEST, null]) {
      const assembled = assemble(sceneWith(pc("gabinete-sem-modelo", { gpu: "gpu" })), manifest);
      expect(assembled.items).toHaveLength(1);
      const box = asBox(itemByKey(assembled, "pc").body);
      expect(box.color).toBe(CATEGORIES.pc_case.boxColor);
      expect(box).not.toHaveProperty("attachments");
    }
  });
});

describe("assembleScene: monitores e extra da mesa com o manifesto real", () => {
  const lamp = product("luminaria-real", "lamp", "lamp_desk");
  const headset = product("headset-real", "headset", "headset_basic");
  const monitor27 = product("monitor-27-real", "monitor", "monitor_27_flat");
  const monitor32 = product("monitor-32-real", "monitor", "monitor_27_flat", { escala: { x: 1.185, y: 1.185 } });
  const monitor32Catalog = product("monitor-32-catalogo", "monitor", "monitor_27_flat", { escala: MONITOR_32 });
  const monitor34 = product("monitor-34-real", "monitor", "monitor_27_flat", { escala: ULTRAWIDE_34 });
  const lookup = lookupOf(lamp, headset, monitor27, monitor32, monitor32Catalog, monitor34);
  const build = (...itens: SceneItem[]) => assembleScene(sceneWith(...itens), lookup, REAL_MANIFEST);
  const SOCKET_EXTRA: Vec3 = [-0.48, 0.75, -0.12];
  const DESK_FRONT: Vec3 = [-0.48, 0.75, 0.12];

  it("parte das escalas do catálogo: 34\" ultrawide 1,33 em X e 32\" 1,19", () => {
    expect(ULTRAWIDE_34).toEqual({ x: 1.33, y: 1.01 });
    expect(MONITOR_32).toEqual({ x: 1.19, y: 1.19 });
  });

  it("um 27\" fica no socket_monitor com a largura do modelo", () => {
    const assembled = build(...monitor(monitor27.id));
    const drawn = itemByKey(assembled, "monitor-0");
    expectPosition(drawn.position, [0, 0.75, -0.12]);
    expect(sizeOf(drawn.body)[0]).toBeCloseTo(0.615, 6);
    expect(assembled.monitorTop).toBeCloseTo(0.75 + 0.466, 6);
  });

  it("dois 27\" ficam lado a lado com 2 cm de folga, centrados no socket_monitor", () => {
    const assembled = build(...monitor(monitor27.id, 2));
    expectPosition(itemByKey(assembled, "monitor-0").position, [-0.3175, 0.75, -0.12]);
    expectPosition(itemByKey(assembled, "monitor-1").position, [0.3175, 0.75, -0.12]);
  });

  it("dois monitores sem modelo usam a largura da caixa para a folga", () => {
    const noModel = product("monitor-caixa", "monitor", null, { escala: { x: 1.2 } });
    const assembled = assembleScene(sceneWith(...monitor(noModel.id, 2)), lookupOf(noModel), REAL_MANIFEST);
    const left = itemByKey(assembled, "monitor-0");
    const right = itemByKey(assembled, "monitor-1");
    const width = asBox(left.body).size[0];
    expect(width).toBeCloseTo(0.615 * 1.2, 6);
    expect(right.position[0] - left.position[0]).toBeCloseTo(width + MONITOR_GAP, 6);
    expect(left.position[0] + right.position[0]).toBeCloseTo(0, 6);
  });

  it("34\" ultrawide: monitor escalado 1,33 x 1,01 e a luminária vai para a frente à esquerda", () => {
    const assembled = build(...monitor(monitor34.id), extra(lamp.id));
    expect(asModel(itemByKey(assembled, "monitor-0").body).scale).toEqual([1.33, 1.01, 1]);
    expectPosition(itemByKey(assembled, "extra-luminaria-real").position, DESK_FRONT);
    expect(assembled.usedExtraSurfaces).toEqual(new Set(["desk"]));
  });

  it.each([
    ["1,185", monitor32],
    ["1,19 do catálogo", monitor32Catalog],
  ])("32\" com escala %s: a luminária fica no socket_extra, a 1 cm ou mais do monitor", (_label, monitor32Product) => {
    const assembled = build(...monitor(monitor32Product.id), extra(lamp.id));
    const drawnLamp = itemByKey(assembled, "extra-luminaria-real");
    const drawnMonitor = itemByKey(assembled, "monitor-0");
    expectPosition(drawnLamp.position, SOCKET_EXTRA);
    const lampRight = drawnLamp.position[0] + sizeOf(drawnLamp.body)[0] / 2;
    const monitorLeft = drawnMonitor.position[0] - sizeOf(drawnMonitor.body)[0] / 2;
    expect(monitorLeft - lampRight).toBeGreaterThanOrEqual(DESK_EXTRA_GAP - 1e-9);
  });

  it("dois 27\" levam a luminária e o headset para a frente à esquerda", () => {
    for (const desk of [lamp, headset]) {
      const assembled = build(...monitor(monitor27.id, 2), extra(desk.id));
      expectPosition(itemByKey(assembled, `extra-${desk.id}`).position, DESK_FRONT);
    }
  });

  it("põe o headset na mesa: no socket_extra sozinho, com 27\" e com 32\"; na frente com 34\"", () => {
    const alone = build(extra(headset.id));
    expectPosition(itemByKey(alone, "extra-headset-real").position, SOCKET_EXTRA);
    expect(alone.usedExtraSurfaces).toEqual(new Set(["desk"]));
    expect(asModel(itemByKey(alone, "extra-headset-real").body).model.id).toBe("headset_basic");
    for (const fits of [monitor27, monitor32, monitor32Catalog]) {
      const assembled = build(...monitor(fits.id), extra(headset.id));
      expectPosition(itemByKey(assembled, "extra-headset-real").position, SOCKET_EXTRA);
    }
    const wide = build(...monitor(monitor34.id), extra(headset.id));
    expectPosition(itemByKey(wide, "extra-headset-real").position, DESK_FRONT);
  });

  it("põe a planta no chão em (0,85, 0, -0,10) e o pôster a 1 cm da parede, em z = -0,31", () => {
    const plant = product("planta-real", "plant", "plant_small");
    const poster = product("poster-real", "poster", "poster_frame");
    const assembled = assembleScene(
      sceneWith(extra(plant.id), extra(poster.id)),
      lookupOf(plant, poster),
      REAL_MANIFEST,
    );
    expectPosition(itemByKey(assembled, "extra-planta-real").position, [0.85, 0, -0.1]);
    const drawnPoster = itemByKey(assembled, "extra-poster-real");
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
  const gabinete = product("gabinete-real", "pc_case", "pc_case_mid");
  const gpu = product("gpu-real", "gpu", "gpu_3fan");
  const keyboard = product("teclado-real", "keyboard", "keyboard_full");
  const mouse = product("mouse-real", "mouse", "mouse_basic");
  const lamp = product("luminaria-real", "lamp", "lamp_desk");
  const monitors = {
    27: product("monitor-27-real", "monitor", "monitor_27_flat"),
    32: product("monitor-32-real", "monitor", "monitor_27_flat", { escala: MONITOR_32 }),
    34: product("monitor-34-real", "monitor", "monitor_27_flat", { escala: ULTRAWIDE_34 }),
  };
  const lookup = lookupOf(gabinete, gpu, keyboard, mouse, lamp, ...Object.values(monitors));

  it.each([
    ["um 27\"", "desk", monitors[27], 1],
    ["um 32\"", "floor", monitors[32], 1],
    ["um 34\" ultrawide", "floor", monitors[34], 1],
    ["dois 27\"", "floor", monitors[27], 2],
  ] as const)(
    "%s com PC (gabinete: %s), teclado completo, mouse e luminária",
    (_label, pcSurface, monitorProduct, quantidade) => {
      const assembled = assembleScene(
        sceneWith(
          pc(gabinete.id, { gpu: gpu.id }),
          ...monitor(monitorProduct.id, quantidade),
          { slot: "teclado", produto_id: keyboard.id },
          { slot: "mouse", produto_id: mouse.id },
          extra(lamp.id),
        ),
        lookup,
        REAL_MANIFEST,
      );
      const pcAnchor = pcSurface === "desk" ? DESK_ANCHORS.desk_120.pc : DESK_ANCHORS.desk_120.pcFloor;
      expect(itemByKey(assembled, "pc").position).toEqual(pcAnchor.position);
      const onDesk = assembled.items.filter((item) => item.position[1] === DESK_TOP_Y);
      expect(onDesk).toHaveLength((pcSurface === "desk" ? 4 : 3) + quantidade);
      expect(collisionsOf(assembled.items)).toEqual([]);
    },
  );

  describe("gabinete no chão, embaixo da mesa", () => {
    const chair = product("cadeira-real", "chair", "chair_gaming");
    const plant = product("planta-real", "plant", "plant_small");
    const poster = product("poster-real", "poster", "poster_frame");
    const assembled = assembleScene(
      sceneWith(
        pc(gabinete.id, { gpu: gpu.id }),
        ...monitor(monitors[27].id, 2),
        { slot: "teclado", produto_id: keyboard.id },
        { slot: "mouse", produto_id: mouse.id },
        { slot: "cadeira", produto_id: chair.id },
        extra(lamp.id),
        extra(plant.id),
        extra(poster.id),
      ),
      lookupOf(gabinete, gpu, keyboard, mouse, chair, lamp, plant, poster, monitors[27]),
      REAL_MANIFEST,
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
      const plantBounds = boundsOf(itemByKey(assembled, "extra-planta-real"));
      expect(chairBounds.min[2]).toBeCloseTo(0.55 - 0.701 / 2, 6);
      expect(chairBounds.min[2] - pcBounds.max[2]).toBeGreaterThanOrEqual(0.02);
      expect(plantBounds.min[0] - pcBounds.max[0]).toBeGreaterThanOrEqual(0.2);
    });
  });
});

describe("assembleScene: extras, chaves e números, casos de borda", () => {
  it("o 1º extra da mesa, seja qual for a categoria, fica no lugar de sempre; o outro vai ao lado", () => {
    const lampLast = assemble(sceneWith(extra("headset"), extra("luminaria")));
    expect(lampLast.items.map((item) => item.key)).toEqual(["extra-headset", "extra-luminaria"]);
    expect(itemByKey(lampLast, "extra-headset").position).toEqual(DESK_ANCHORS.desk_120.extras.desk.position);
    const headsetLast = assemble(sceneWith(extra("luminaria"), extra("headset")));
    expect(headsetLast.items.map((item) => item.key)).toEqual(["extra-luminaria", "extra-headset"]);
    expect(headsetLast.usedExtraSurfaces).toEqual(new Set(["desk"]));
  });

  it.each(["caixa_de_som", "constructor", "toString", "__proto__"])(
    "ignora extra de categoria desconhecida (%s) sem ocupar superfície",
    (categoria) => {
      const strange = { ...product(`peca-${categoria}`, "lamp", "lamp_desk"), categoria } as unknown as PublicProduct;
      const lookup = (id: string) => (id === strange.id ? strange : lookupAll(id));
      const assembled = assembleScene(sceneWith(extra(strange.id), extra("planta")), lookup, MANIFEST);
      expect(assembled.items.map((item) => item.key)).toEqual(["extra-planta"]);
      expect(assembled.usedExtraSurfaces).toEqual(new Set(["floor"]));
    },
  );

  it("usa a caixa do extra quando o modelo dele é de outra categoria", () => {
    const wrong = product("luminaria-errada", "lamp", "plant_small");
    const assembled = assembleScene(sceneWith(extra(wrong.id)), lookupOf(wrong), MANIFEST);
    const drawn = itemByKey(assembled, "extra-luminaria-errada");
    expect(asBox(drawn.body).color).toBe(CATEGORIES.lamp.boxColor);
    expect(drawn.position).toEqual(DESK_ANCHORS.desk_120.extras.desk.position);
  });

  it("nunca espelha nem zera pela escala: negativa e zero viram o mínimo, infinita vira 1", () => {
    const escala = { x: -1, y: 0, z: Number.POSITIVE_INFINITY };
    const withModel = product("mouse-estranho", "mouse", "mouse_basic", { escala });
    const withoutModel = product("mouse-estranho-caixa", "mouse", null, { escala });
    const lookup = lookupOf(withModel, withoutModel);
    const model = asModel(
      itemByKey(assembleScene(sceneWith({ slot: "mouse", produto_id: withModel.id }), lookup, MANIFEST), "mouse")
        .body,
    );
    expect(model.scale).toEqual([SCALE_MIN, SCALE_MIN, 1]);
    const box = asBox(
      itemByKey(assembleScene(sceneWith({ slot: "mouse", produto_id: withoutModel.id }), lookup, MANIFEST), "mouse")
        .body,
    );
    expect(box.size[0]).toBeCloseTo(0.065 * SCALE_MIN, 6);
    expect(box.size[1]).toBeCloseTo(0.04 * SCALE_MIN, 6);
    expect(box.size[2]).toBeCloseTo(0.125, 6);
    expect(box.size.every((value) => value > 0)).toBe(true);
  });

  it("dá as mesmas chaves, na mesma ordem, seja qual for a ordem dos itens na cena", () => {
    const itens: SceneItem[] = [
      pc("gabinete", { gpu: "gpu" }),
      ...monitor("monitor-27", 2),
      { slot: "teclado", produto_id: "teclado" },
      { slot: "mouse", produto_id: "mouse" },
      { slot: "cadeira", produto_id: "cadeira" },
      extra("poster"),
      extra("luminaria"),
      extra("planta"),
    ];
    const keys = assemble(sceneWith(...itens)).items.map((item) => item.key);
    expect(assemble(sceneWith(...[...itens].reverse())).items.map((item) => item.key)).toEqual(keys);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("mantém a chave do slot ao trocar a peça e a do segundo monitor ao voltar a um", () => {
    const before = assemble(sceneWith(pc("gabinete"), ...monitor("monitor-27", 2)));
    const after = assemble(sceneWith(pc("gabinete-fechado"), ...monitor("monitor-34", 1)));
    expect(before.items.map((item) => item.key)).toEqual(["pc", "monitor-0", "monitor-1"]);
    expect(after.items.map((item) => item.key)).toEqual(["pc", "monitor-0"]);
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

  it.each([
    ["modelos reais", REAL_MANIFEST],
    ["caixas", null],
  ] as const)("não gera NaN nem infinito com escalas inválidas em todas as peças (%s)", (_label, manifest) => {
    const escala = { x: Number.NaN, y: Number.POSITIVE_INFINITY, z: Number.NEGATIVE_INFINITY };
    const products = [
      product("g", "pc_case", "pc_case_mid", { escala }),
      product("v", "gpu", "gpu_3fan", { escala }),
      product("m", "monitor", "monitor_27_flat", { escala }),
      product("t", "keyboard", "keyboard_full", { escala }),
      product("r", "mouse", "mouse_basic", { escala }),
      product("c", "chair", "chair_gaming", { escala }),
      product("l", "lamp", "lamp_desk", { escala }),
      product("p", "plant", "plant_small", { escala }),
      product("q", "poster", "poster_frame", { escala }),
    ];
    const assembled = assembleScene(
      sceneWith(
        pc("g", { gpu: "v" }),
        ...monitor("m", 2),
        { slot: "teclado", produto_id: "t" },
        { slot: "mouse", produto_id: "r" },
        { slot: "cadeira", produto_id: "c" },
        extra("l"),
        extra("p"),
        extra("q"),
      ),
      lookupOf(...products),
      manifest,
    );
    expect(assembled.items).toHaveLength(9);
    const numbers = assembled.items.flatMap((item) => [
      ...item.position,
      item.rotationY,
      ...numbersOf(item.body),
    ]);
    expect(numbers.filter((value) => !Number.isFinite(value))).toEqual([]);
    expect(Number.isFinite(assembled.monitorTop)).toBe(true);
  });
});

describe("assembleScene: vários extras por superfície (T86)", () => {
  const lamps = ["lum-a", "lum-b", "lum-c", "lum-d", "lum-e", "lum-f", "lum-g"].map((id) => product(id, "lamp", "lamp_desk"));
  const small = ["mini-a", "mini-b", "mini-c", "mini-d", "mini-e"].map((id) =>
    product(id, "headset", "headset_basic"),
  );
  const posters = ["quadro-a", "quadro-b", "quadro-c", "quadro-d"].map((id) => product(id, "poster", "poster_frame"));
  const plants = ["vaso-a", "vaso-b", "vaso-c"].map((id) => product(id, "plant", "plant_small"));
  const extraProducts = new Map([...lamps, ...small, ...posters, ...plants].map((item) => [item.id, item]));
  const lookup = (id: string) => extraProducts.get(id) ?? lookupAll(id);
  const on = (desk: DeskModelId, ...itens: SceneItem[]): Scene => {
    const empty = createEmptyScene();
    return { ...empty, mesa: { ...empty.mesa, modelo: desk }, itens };
  };
  const at = (produto_id: string, superficie: "mesa" | "prateleira" | "chao" | "parede"): SceneItem => ({
    slot: "extra",
    produto_id,
    superficie,
  });
  const build = (scene: Scene) => assembleScene(scene, lookup, MANIFEST);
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
      const box = itemBoxOf(item);
      const inside = (rect: { minX: number; maxX: number; minZ: number; maxZ: number }) =>
        box.min[0] >= rect.minX - 1e-6 && box.max[0] <= rect.maxX + 1e-6 && box.min[2] >= rect.minZ - 1e-6 && box.max[2] <= rect.maxZ + 1e-6;
      expect(inside(top) || (arm !== null && inside(arm)), item.key).toBe(true);
    }
  }

  it.each(DESK_MODEL_IDS)("%s: 1 monitor, até 6 extras na mesa lado a lado, sem cruzar nada nem passar da borda", (desk) => {
    const scene = on(desk, ...monitor("monitor-27"), ...lamps.slice(0, 6).map((item) => extra(item.id)));
    const assembled = build(scene);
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
    const assembled = build(on("desk_160", ...monitor("monitor-27"), ...lamps.slice(0, 4).map((item) => extra(item.id))));
    expect(assembled.extras.map((outcome) => outcome.encaixe)).toEqual([
      "mesa_esquerda_1",
      "mesa_direita_1",
      "mesa_esquerda_2",
      "mesa_direita_2",
    ]);
    const [first] = drawnExtras(assembled);
    expect(first?.position).toEqual(DESK_ANCHORS.desk_160.extras.desk.position);
    expectNoOverlap(assembled);
  });

  it("o 7º extra da mesa é recusado: a mesa leva até 6", () => {
    const assembled = build(on("desk_160", ...small.slice(0, 5).map((item) => extra(item.id)), ...lamps.slice(0, 2).map((item) => extra(item.id))));
    expect(assembled.extras.filter((outcome) => outcome.blocker === null)).toHaveLength(6);
    expect(assembled.extras[6]?.blocker).toBe("cheia");
  });

  it.each([
    ["dois monitores", [...monitor("monitor-27", 2)]],
    ["monitor em retrato", [{ slot: "monitor", produto_id: "monitor-27", orientacao: "retrato" } as SceneItem]],
    ["monitor no braço", [{ slot: "monitor", produto_id: "monitor-27", orientacao: "paisagem", suporte: "braco" } as SceneItem]],
    ["gabinete na mesa à direita", [...monitor("monitor-27"), { ...pc("gabinete"), posicao: "mesa_direita" } as SceneItem]],
    ["gabinete na mesa à esquerda", [...monitor("monitor-27"), { ...pc("gabinete"), posicao: "mesa_esquerda" } as SceneItem]],
  ])("%s: os extras da mesa desviam de tudo no tampo", (_label, fixed) => {
    for (const desk of DESK_MODEL_IDS) {
      const assembled = build(on(desk, ...(fixed as SceneItem[]), ...small.slice(0, 4).map((item) => extra(item.id))));
      expectNoOverlap(assembled);
      expectOnDesk(assembled, desk);
    }
  });

  it("gaveteiro à direita: os extras da mesa e do chão ficam iguais (a mesa espelha só embaixo)", () => {
    const itens = [...monitor("monitor-27"), ...small.slice(0, 3).map((item) => extra(item.id)), extra("vaso-a"), extra("vaso-b")];
    const left = build(on("desk_120_drawers", ...itens));
    const scene = on("desk_120_drawers", ...itens);
    const right = build({ ...scene, mesa: { ...scene.mesa, gaveteiro: "direita" } });
    expect(drawnExtras(right).map((item) => item.position)).toEqual(drawnExtras(left).map((item) => item.position));
    expectNoOverlap(right);
  });

  it("chão: a 1ª planta no lugar de sempre, a 2ª do outro lado da mesa, a 3ª recusada", () => {
    const assembled = build(on("desk_120", extra("vaso-a"), extra("vaso-b"), extra("vaso-c")));
    const [first, second] = drawnExtras(assembled);
    expect(first?.position).toEqual(DESK_ANCHORS.desk_120.extras.floor.position);
    expect(second?.position[0]).toBeLessThan(DESK_ANCHORS.desk_120.top.minX);
    expect(second?.position[0]).toBeGreaterThan(ROOM.leftWallX);
    expect(assembled.extras.map((outcome) => outcome.blocker)).toEqual([null, null, "cheia"]);
  });

  it("parede: o 1º pôster no lugar de sempre, os outros ao lado, sem cruzar nada; o 4º recusado", () => {
    const assembled = build(on("desk_120", ...monitor("monitor-27"), ...posters.map((item) => extra(item.id))));
    const drawn = drawnExtras(assembled);
    expect(drawn[0]?.position[0]).toBe(DESK_ANCHORS.desk_120.extras.wall.position[0]);
    expect(drawn).toHaveLength(3);
    expect(assembled.extras[3]?.blocker).toBe("cheia");
    expectNoOverlap(assembled);
  });

  it.each(DESK_MODEL_IDS)("%s: com a prateleira e o painel, nenhum pôster fica atrás da prateleira", (desk) => {
    const scene = { ...on(desk, ...monitor("monitor-27"), ...posters.slice(0, 3).map((item) => extra(item.id))), prateleira: { painel: true } };
    const assembled = build(scene);
    const shelf = assembled.wallShelf.layout.shelf;
    if (!shelf) return;
    const [sx, sy] = shelf.position;
    for (const poster of drawnExtras(assembled)) {
      const box = itemBoxOf(poster);
      const crossesX = box.min[0] < sx + shelf.width / 2 && box.max[0] > sx - shelf.width / 2;
      const crossesY = box.min[1] < sy + 0.025 + 0.47 && box.max[1] > sy;
      expect(crossesX && crossesY, poster.key).toBe(false);
    }
  });

  it("prateleira: 4 objetos em cima, nos encaixes da esquerda para a direita; o 5º recusado (cheia)", () => {
    const itens = [...small.slice(0, 2), ...lamps.slice(0, 3)].map((item) => at(item.id, "prateleira"));
    const assembled = build({ ...on("desk_120", ...monitor("monitor-27"), ...itens), prateleira: {} });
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
    const assembled = build(on("desk_120", at("lum-a", "prateleira")));
    expect(drawnExtras(assembled)).toEqual([]);
    expect(assembled.extras).toEqual([
      { produtoId: "lum-a", superficie: "prateleira", encaixe: null, blocker: "sem_prateleira" },
    ]);
  });

  it("prateleira: a planta de 0,245 m de fundo não cabe (grande demais)", () => {
    const assembled = build({ ...on("desk_120", at("vaso-a", "prateleira")), prateleira: {} });
    expect(assembled.extras[0]?.blocker).toBe("grande");
  });

  it("o marcador visita mesa, prateleira, chão e parede; com tudo cheio, fica preenchido", () => {
    const withShelf = build({ ...on("desk_120", extra("lum-a")), prateleira: {} });
    expect(withShelf.slotAnchors.extra.position[1]).toBeGreaterThan(1.4);
    expect(withShelf.extrasFull).toBe(false);
    const twelve = build(on("desk_160", ...[...lamps, ...small].slice(0, 12).map((item) => extra(item.id))));
    expect(twelve.extrasFull).toBe(true);
  });
});
