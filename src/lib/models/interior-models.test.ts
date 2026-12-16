import { readFileSync } from "node:fs";
import path from "node:path";
import { Euler, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { CASE_MODEL_IDS } from "./case-models";
import { MODEL_CATEGORIES } from "./contract";
import {
  boardSocket,
  cableDropNode,
  cableFootNode,
  CASE_FAN_MODEL_IDS,
  CASE_FAN_SIZE,
  CASE_INTERIOR,
  fanTurnOf,
  GPU_SOCKETS,
  HOSE,
  hoseControlPoints,
  HOSE_SOCKETS,
  INTERIOR_CATEGORIES,
  INTERIOR_GPU_MODEL_IDS,
  INTERIOR_MODELS_BY_CATEGORY,
  INTERIOR_TURNS,
  lodInteriorNode,
  MOTHERBOARD_OF,
  MOTHERBOARD_SOCKETS,
  PCIE_CABLE_DROP,
  PCIE_CABLE_FLOOR,
  pcieCablePose,
  type PcieCableId,
  PUMP_OUTLET,
  PUMP_PARTS,
  RADIATOR_FANS,
  RADIATOR_MODEL_IDS,
  RADIATOR_OUTLET,
  RAM_SLOTS,
  ramSocket,
  type EulerTuple,
} from "./interior-models";
import { parseModelManifest, type ModelManifest } from "./manifest";
import { findModel } from "./params";

const MODELS_DIR = path.join(process.cwd(), "public", "models");

const MANIFEST: ModelManifest = (() => {
  const result = parseModelManifest(JSON.parse(readFileSync(path.join(MODELS_DIR, "manifest.json"), "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

interface GltfNode {
  name?: string;
  translation?: [number, number, number];
  scale?: number[];
  rotation?: number[];
  children?: number[];
  mesh?: number;
}

interface GltfJson {
  nodes: GltfNode[];
  meshes: { primitives: { attributes: { POSITION: number } }[] }[];
  accessors: { min?: number[]; max?: number[] }[];
}

/** Só o bloco JSON do GLB, sem decodificar malhas. */
function gltfOf(id: string): GltfJson {
  const buffer = readFileSync(path.join(MODELS_DIR, modelOf(id).file));
  const length = buffer.readUInt32LE(12);
  return JSON.parse(buffer.subarray(20, 20 + length).toString("utf8")) as GltfJson;
}

function nodesOf(id: string): GltfNode[] {
  return gltfOf(id).nodes;
}

function nodeOf(id: string, name: string): GltfNode {
  const node = nodesOf(id).find((candidate) => candidate.name === name);
  if (!node) throw new Error(`${id} sem ${name}`);
  return node;
}

/** Caixa de um nó raiz com malha (min e max do POSITION, mais a translação do nó). */
function boundsOf(id: string, name: string): { min: number[]; max: number[] } {
  const gltf = gltfOf(id);
  const node = nodeOf(id, name);
  const offset = node.translation ?? [0, 0, 0];
  const primitives = gltf.meshes[node.mesh ?? -1]?.primitives ?? [];
  const accessors = primitives.map((primitive) => gltf.accessors[primitive.attributes.POSITION]);
  const min = [0, 1, 2].map((k) => Math.min(...accessors.map((a) => a?.min?.[k] ?? Infinity)) + (offset[k] ?? 0));
  const max = [0, 1, 2].map((k) => Math.max(...accessors.map((a) => a?.max?.[k] ?? -Infinity)) + (offset[k] ?? 0));
  return { min, max };
}

function modelOf(id: string) {
  const model = findModel(MANIFEST, id);
  if (!model) throw new Error(`${id} fora do manifesto`);
  return model;
}

function socketAt(id: string, name: string): [number, number, number] {
  const node = nodesOf(id).find((candidate) => candidate.name === name);
  if (!node?.translation) throw new Error(`${id} sem ${name}`);
  return node.translation;
}

/** Aplica um giro do contrato a uma direção, como o three.js faz no objeto. */
function turned(turn: EulerTuple, direction: [number, number, number]): number[] {
  const [x, y, z, order] = turn;
  const result = new Vector3(...direction).applyEuler(new Euler(x, y, z, order));
  return result.toArray().map((value) => Math.round(value * 1e6) / 1e6 + 0);
}

describe("ids do interior no manifesto", () => {
  it("as categorias novas estão no contrato e cada uma lista exatamente os modelos dela no manifesto", () => {
    for (const category of INTERIOR_CATEGORIES) {
      expect(MODEL_CATEGORIES, category).toContain(category);
      const inManifest = MANIFEST.models.filter((model) => model.category === category).map((model) => model.id);
      expect([...inManifest].sort(), category).toEqual([...INTERIOR_MODELS_BY_CATEGORY[category]].sort());
    }
  });

  it("as GPUs do interior são da categoria gpu, com socket_pcie e socket_power", () => {
    for (const id of INTERIOR_GPU_MODEL_IDS) {
      expect(modelOf(id).category, id).toBe("gpu");
      expect(modelOf(id).sockets, id).toEqual(expect.arrayContaining([GPU_SOCKETS.pcie, GPU_SOCKETS.power]));
    }
  });

  it.each(Object.entries(MOTHERBOARD_OF))("placa %s: cpu, slot da GPU, 24 pinos e os slots de memória", (size, id) => {
    const slots = RAM_SLOTS[size as keyof typeof RAM_SLOTS];
    const rams = Array.from({ length: slots }, (_, index) => ramSocket(index + 1));
    expect([...modelOf(id).sockets].sort()).toEqual([...Object.values(MOTHERBOARD_SOCKETS), ...rams].sort());
  });

  it("bomba e radiadores têm as duas saídas; a bomba, o anel e a tela", () => {
    for (const id of ["aio_pump", ...RADIATOR_MODEL_IDS]) {
      expect([...modelOf(id).sockets].sort(), id).toEqual([...HOSE_SOCKETS]);
    }
    expect([...modelOf("aio_pump").params.parts].sort()).toEqual([...PUMP_PARTS]);
  });

  it.each(RADIATOR_MODEL_IDS)("%s: o comprimento é ventoinhas x 0,12 + 0,035", (id) => {
    expect(modelOf(id).dimensions_m.z).toBeCloseTo(RADIATOR_FANS[id] * 0.12 + 0.035, 3);
  });

  it.each(CASE_FAN_MODEL_IDS)("%s: o lado do manifesto", (id) => {
    const { x, z } = modelOf(id).dimensions_m;
    expect([x, z]).toEqual([CASE_FAN_SIZE[id], CASE_FAN_SIZE[id]]);
  });

  it("nenhum cabo estica inteiro", () => {
    for (const id of INTERIOR_MODELS_BY_CATEGORY.cable) {
      expect(modelOf(id).params.scale_axes, id).toEqual([]);
    }
  });

  it.each(Object.keys(PCIE_CABLE_DROP) as PcieCableId[])(
    "%s: descida e passa-cabo em nós filhos do corpo, na altura da tabela, só com translação",
    (id) => {
      const nodes = nodesOf(id);
      const body = nodeOf(id, `${id}_body`);
      const children = (body.children ?? []).map((index) => nodes[index]?.name);
      expect(children.sort()).toEqual([cableDropNode(id), cableFootNode(id)].sort());
      const drop = nodeOf(id, cableDropNode(id));
      const foot = nodeOf(id, cableFootNode(id));
      expect(drop.translation?.[1]).toBeCloseTo(PCIE_CABLE_DROP[id].top, 5);
      expect(foot.translation?.[1]).toBeCloseTo(PCIE_CABLE_DROP[id].floor, 5);
      expect(drop.translation?.[0]).toBeCloseTo(foot.translation?.[0] ?? NaN, 5);
      for (const node of [body, drop, foot]) {
        expect(node.rotation).toBeUndefined();
        expect(node.scale).toBeUndefined();
      }
    },
  );
});

describe("CASE_INTERIOR: o que cada gabinete aceita", () => {
  it("cobre os sete gabinetes", () => {
    expect(Object.keys(CASE_INTERIOR).sort()).toEqual([...CASE_MODEL_IDS].sort());
  });

  it.each(CASE_MODEL_IDS)("%s: os encaixes do GLB batem com a tabela", (id) => {
    const interior = CASE_INTERIOR[id];
    const sockets = modelOf(id).sockets;
    expect(sockets.filter((name) => name.startsWith("socket_mb_")).sort()).toEqual(
      interior.boards.map(boardSocket).sort(),
    );
    expect(sockets.includes("socket_psu")).toBe(interior.psu !== null);
    expect(sockets.includes("socket_rad_top")).toBe(interior.radiatorTop > 0);
    expect(sockets.includes("socket_rad_front")).toBe(interior.radiatorFront > 0);
    expect(sockets.includes("socket_gpu_vertical")).toBe(interior.verticalGpu);
    expect(sockets.includes("socket_floor_vertical")).toBe(interior.verticalGpu);
    expect(sockets).toEqual(expect.arrayContaining(["socket_floor", "socket_gpu", ...interior.radiatorFrontBlocks]));
    for (const name of sockets.filter((socket) => socket.startsWith("socket_fan_"))) {
      expect(fanTurnOf(name), `${id} ${name}`).toBeDefined();
    }
  });

  it.each(CASE_MODEL_IDS)("%s: o interior simplificado fica num nó próprio, fora das partes", (id) => {
    expect(nodesOf(id).map((node) => node.name)).toContain(lodInteriorNode(id));
    expect(modelOf(id).params.parts).not.toContain(lodInteriorNode(id));
  });

  it.each(CASE_MODEL_IDS)("%s: o maior radiador, centrado no encaixe, fica dentro do gabinete", (id) => {
    const { radiatorTop, radiatorFront } = CASE_INTERIOR[id];
    const { y: height, z: depth } = modelOf(id).dimensions_m;
    if (radiatorTop > 0) {
      const half = (radiatorTop * 0.12 + 0.035) / 2;
      const z = socketAt(id, "socket_rad_top")[2];
      expect(z - half).toBeGreaterThan(-depth / 2);
      expect(z + half).toBeLessThan(depth / 2);
    }
    if (radiatorFront > 0) {
      const half = (radiatorFront * 0.12 + 0.035) / 2;
      const y = socketAt(id, "socket_rad_front")[1];
      expect(y - half).toBeGreaterThan(0);
      expect(y + half).toBeLessThan(height);
    }
  });

  it("os pisos dos cabos ficam abaixo da GPU, no slot e na vertical", () => {
    for (const id of CASE_MODEL_IDS) {
      const floor = socketAt(id, "socket_floor")[1];
      expect(floor, id).toBeGreaterThan(0);
      expect(floor, id).toBeLessThan(socketAt(id, "socket_gpu")[1]);
      if (CASE_INTERIOR[id].verticalGpu) {
        const vertical = socketAt(id, "socket_floor_vertical")[1];
        expect(vertical, id).toBeGreaterThanOrEqual(floor);
        expect(vertical, id).toBeLessThan(socketAt(id, "socket_gpu_vertical")[1]);
      }
    }
  });

  it.each(CASE_MODEL_IDS)("%s: as ventoinhas da frente têm o lado da tabela, 6 mm entre elas", (id) => {
    const heights = modelOf(id)
      .sockets.filter((name) => name.startsWith("socket_fan_front_"))
      .map((name) => socketAt(id, name)[1])
      .sort((a, b) => a - b);
    for (let index = 1; index < heights.length; index += 1) {
      expect((heights[index] ?? 0) - (heights[index - 1] ?? 0)).toBeCloseTo(CASE_INTERIOR[id].frontFan + 0.006, 3);
    }
  });

  it.each(CASE_MODEL_IDS)("%s: o cooler torre cabe até o vidro só onde a tabela diz", (id) => {
    const board = CASE_INTERIOR[id].boards[0];
    if (!board) throw new Error(`${id} sem placa`);
    const cpuX = socketAt(id, boardSocket(board))[0] + socketAt(MOTHERBOARD_OF[board], MOTHERBOARD_SOCKETS.cpu)[0];
    const glassX = boundsOf(id, "part_glass_panel").max[0] ?? NaN;
    const towerTop = cpuX - modelOf("cooler_tower_dual").dimensions_m.x;
    expect(towerTop > glassX, id).toBe(CASE_INTERIOR[id].tower);
  });
});

describe("INTERIOR_TURNS: os giros do contrato", () => {
  it("o corpo das ventoinhas (-Y sem giro) entra no gabinete em cada lugar", () => {
    expect(turned(INTERIOR_TURNS.fanTop, [0, -1, 0])).toEqual([0, -1, 0]);
    expect(turned(INTERIOR_TURNS.fanFront, [0, -1, 0])).toEqual([0, 0, -1]);
    expect(turned(INTERIOR_TURNS.fanRear, [0, -1, 0])).toEqual([0, 0, 1]);
    expect(turned(INTERIOR_TURNS.fanBottom, [0, -1, 0])).toEqual([0, 1, 0]);
    expect(fanTurnOf("socket_fan_rear")).toBe(INTERIOR_TURNS.fanRear);
    expect(fanTurnOf("socket_fan_bottom_2")).toBe(INTERIOR_TURNS.fanBottom);
    expect(fanTurnOf("socket_gpu")).toBeUndefined();
  });

  it("radiador na frente: ventoinhas para dentro, tanque em cima e saídas para dentro", () => {
    expect(turned(INTERIOR_TURNS.radiatorFront, [0, -1, 0])).toEqual([0, 0, -1]);
    expect(turned(INTERIOR_TURNS.radiatorFront, [0, 0, 1])).toEqual([0, 1, 0]);
    expect(turned(INTERIOR_TURNS.radiatorFront, [...RADIATOR_OUTLET])).toEqual([0, 0, -1]);
  });

  it("GPU: no slot corre para a frente; na vertical, ventoinhas para o vidro e conectores para cima", () => {
    expect(turned(INTERIOR_TURNS.gpuSlot, [1, 0, 0])).toEqual([0, 0, 1]);
    expect(turned(INTERIOR_TURNS.gpuSlot, [0, 0, 1])).toEqual([-1, 0, 0]);
    expect(turned(INTERIOR_TURNS.gpuVertical, [0, -1, 0])).toEqual([-1, 0, 0]);
    expect(turned(INTERIOR_TURNS.gpuVertical, [0, 0, 1])).toEqual([0, 1, 0]);
    expect(turned(INTERIOR_TURNS.gpuVertical, [1, 0, 0])).toEqual([0, 0, 1]);
  });
});

describe("cabos e mangueiras", () => {
  it("pcieCablePose: o passa-cabo no piso e só a fita reta esticada", () => {
    expect(pcieCablePose("cable_pcie", 0.258, 0.108)).toEqual({ dropScaleY: expect.closeTo(1, 6), footY: expect.closeTo(-0.15, 6) });
    expect(pcieCablePose("cable_pcie_vertical", 0.2455, 0.1055).dropScaleY).toBeCloseTo(1, 6);
    const low = pcieCablePose("cable_pcie", 0.258, 0.026);
    expect(low.footY).toBeCloseTo(-0.232, 6);
    expect(low.dropScaleY).toBeCloseTo((0.232 - 0.015) / 0.135, 6);
    expect(pcieCablePose("cable_pcie_angled", 0.11, 0.026).dropScaleY).toBeCloseTo(0.084 / 0.15, 6);
    expect(() => pcieCablePose("cable_pcie", 0.1, 0.1)).toThrow();
  });

  it("cada cabo PCIe tem o piso dele no gabinete; os estreitos levam o de plugue em L", () => {
    expect(PCIE_CABLE_FLOOR.cable_pcie_vertical).toBe("socket_floor_vertical");
    for (const id of CASE_MODEL_IDS) {
      expect(modelOf(id).sockets, id).toContain(PCIE_CABLE_FLOOR[CASE_INTERIOR[id].pcieCable]);
    }
    expect(CASE_INTERIOR.case_compact.pcieCable).toBe("cable_pcie_angled");
    expect(CASE_INTERIOR.case_mini.pcieCable).toBe("cable_pcie_angled");
  });

  it("hoseControlPoints: pares sem cruzar, ponta a ponta, com a de fora mais afastada da placa", () => {
    const pump = [
      [0.06, 0.39, -0.08],
      [0.06, 0.39, -0.1],
    ] as const;
    const radiator = [
      [-0.026, 0.37, 0.134],
      [0.024, 0.37, 0.134],
    ] as const;
    const [inner, outer] = hoseControlPoints(pump, PUMP_OUTLET, radiator, [0, 0, -1]);
    expect(inner).toHaveLength(5);
    // A saída da bomba mais perto do radiador vai na saída mais perto da placa (+X).
    expect(inner[0]).toEqual(pump[0]);
    expect(inner[4]).toEqual(radiator[1]);
    expect(outer[0]).toEqual(pump[1]);
    expect(outer[4]).toEqual(radiator[0]);
    expect(inner[1]?.[1]).toBeCloseTo(0.39 + HOSE.pumpStub, 9);
    expect(inner[3]?.[2]).toBeCloseTo(0.134 - HOSE.radiatorStub, 9);
    const middleX = (point: readonly number[] | undefined, a: number, b: number) => (point?.[0] ?? 0) - (a + b) / 2;
    expect(middleX(inner[2], 0.06, 0.024)).toBeCloseTo(-HOSE.lift, 9);
    expect(middleX(outer[2], 0.06, -0.026)).toBeCloseTo(-HOSE.lift - HOSE.spread, 9);
  });

  it("no gabinete espelhado, o afastamento vai para +X", () => {
    const pump = [
      [-0.06, 0.39, -0.08],
      [-0.06, 0.39, -0.1],
    ] as const;
    const radiator = [
      [0.026, 0.37, 0.134],
      [-0.024, 0.37, 0.134],
    ] as const;
    const [inner, outer] = hoseControlPoints(pump, PUMP_OUTLET, radiator, [0, 0, -1], [1, 0, 0]);
    expect(inner[4]).toEqual(radiator[1]);
    expect(outer[4]).toEqual(radiator[0]);
    expect(inner[2]?.[0]).toBeCloseTo((-0.06 + -0.024) / 2 + HOSE.lift, 9);
  });
});
