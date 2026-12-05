import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MONITOR_ARM_PRODUCT_IDS } from "@/lib/scene/monitor-arm";
import { parseModelManifest, type ModelManifest } from "./manifest";
import {
  armNodes,
  MONITOR_ARM,
  MONITOR_ARM_MODEL_IDS,
  MONITOR_ARM_MODEL_OF,
  MONITOR_VESA,
} from "./monitor-arm-models";
import { MONITOR_MODEL_IDS } from "./monitor-models";
import { findModel } from "./params";

const MODELS_DIR = path.join(process.cwd(), "public", "models");

const MANIFEST: ModelManifest = (() => {
  const result = parseModelManifest(JSON.parse(readFileSync(path.join(MODELS_DIR, "manifest.json"), "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

interface GltfNode {
  name?: string;
  mesh?: number;
  children?: number[];
  translation?: [number, number, number];
  rotation?: number[];
  scale?: number[];
}

interface GltfJson {
  nodes: GltfNode[];
  meshes: { primitives: { attributes: { POSITION: number } }[] }[];
  accessors: { min?: number[]; max?: number[] }[];
}

/** Só o bloco JSON do GLB: nós, malhas e os limites das posições, sem decodificar nada. */
function readGlbJson(file: string): GltfJson {
  const buffer = readFileSync(path.join(MODELS_DIR, file));
  const length = buffer.readUInt32LE(12);
  return JSON.parse(buffer.subarray(20, 20 + length).toString("utf8")) as GltfJson;
}

function gltfOf(id: string): GltfJson {
  const model = findModel(MANIFEST, id);
  if (!model) throw new Error(`${id} fora do manifesto`);
  return readGlbJson(model.file);
}

function node(gltf: GltfJson, name: string): GltfNode {
  const found = gltf.nodes.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`sem o nó ${name}`);
  return found;
}

function translationOf(gltf: GltfJson, name: string): [number, number, number] {
  return node(gltf, name).translation ?? [0, 0, 0];
}

function childNames(gltf: GltfJson, name: string): string[] {
  return (node(gltf, name).children ?? []).map((index) => gltf.nodes[index]?.name ?? "");
}

/** Caixa da malha do nó (sem filhos), pelos `min`/`max` das posições de cada primitiva. */
function meshBounds(gltf: GltfJson, name: string): { min: number[]; max: number[] } {
  const mesh = gltf.meshes[node(gltf, name).mesh ?? -1];
  if (!mesh) throw new Error(`${name} sem malha`);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const primitive of mesh.primitives) {
    const accessor = gltf.accessors[primitive.attributes.POSITION];
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis] ?? Infinity, accessor?.min?.[axis] ?? Infinity);
      max[axis] = Math.max(max[axis] ?? -Infinity, accessor?.max?.[axis] ?? -Infinity);
    }
  }
  return { min, max };
}

const MM = 0.001;

describe("MONITOR_ARM: as medidas do braço conferem com os nós do GLB", () => {
  it("os dois modelos estão no manifesto como monitor_arm, com cor, sem escala nem partes e com os sockets VESA", () => {
    for (const id of MONITOR_ARM_MODEL_IDS) {
      const model = findModel(MANIFEST, id);
      expect(model?.category, id).toBe("monitor_arm");
      expect(model?.params, id).toEqual({ color: true, scale_axes: [], parts: [] });
    }
    expect(findModel(MANIFEST, "monitor_arm_single")?.sockets).toEqual(["socket_vesa_1"]);
    expect(findModel(MANIFEST, "monitor_arm_double")?.sockets).toEqual(["socket_vesa_1", "socket_vesa_2"]);
  });

  it.each(MONITOR_ARM_MODEL_IDS)("%s: hierarquia lower → upper → head → socket_vesa, só com translação", (id) => {
    const gltf = gltfOf(id);
    const rest = MONITOR_ARM.restCollars[id];
    expect(childNames(gltf, `${id}_body`).sort()).toEqual(rest.map((_, index) => armNodes(index === 0 ? 1 : 2).lower).sort());
    rest.forEach((collar, position) => {
      const nodes = armNodes(position === 0 ? 1 : 2);
      expect(childNames(gltf, nodes.lower)).toEqual([nodes.upper]);
      expect(childNames(gltf, nodes.upper)).toEqual([nodes.head]);
      expect(childNames(gltf, nodes.head)).toEqual([nodes.socket]);
      for (const name of Object.values(nodes)) {
        expect(node(gltf, name).rotation, name).toBeUndefined();
        expect(node(gltf, name).scale, name).toBeUndefined();
      }
      // Colar de repouso, L1 e a subida do cotovelo, L2 e o alcance da cabeça.
      expect(translationOf(gltf, nodes.lower)[1]).toBeCloseTo(collar, 5);
      const [upperX, upperY, upperZ] = translationOf(gltf, nodes.upper);
      expect(upperX).toBeCloseTo(0, 6);
      expect(upperY).toBeCloseTo(MONITOR_ARM.elbowRise, 5);
      expect(upperZ).toBeCloseTo(MONITOR_ARM.lowerLength, 5);
      expect(translationOf(gltf, nodes.head)).toEqual([0, 0, expect.closeTo(MONITOR_ARM.upperLength, 5)]);
      expect(translationOf(gltf, nodes.socket)).toEqual([0, 0, expect.closeTo(MONITOR_ARM.headReach, 5)]);
    });
  });

  it("a caixa do manifesto é a do STYLE_KIT: do manípulo ao topo do poste e da placa de trás à face da placa", () => {
    const { x, y, z } = findModel(MANIFEST, "monitor_arm_single")?.dimensions_m ?? { x: 0, y: 0, z: 0 };
    expect(y).toBeCloseTo(MONITOR_ARM.poleTop - MONITOR_ARM.clamp.bottom, 3);
    expect(z).toBeCloseTo(MONITOR_ARM.lowerLength + MONITOR_ARM.upperLength + MONITOR_ARM.headReach - MONITOR_ARM.clamp.back, 3);
    expect(x).toBeCloseTo(MONITOR_ARM.plateSize, 3);
  });

  it("os colares do duplo em repouso ficam separados pelo mínimo e dentro da faixa", () => {
    const [low = 0, high = 0] = MONITOR_ARM.restCollars.monitor_arm_double;
    expect(high - low).toBeGreaterThanOrEqual(MONITOR_ARM.collarGap);
    for (const collar of [low, high, ...MONITOR_ARM.restCollars.monitor_arm_single]) {
      expect(collar).toBeGreaterThanOrEqual(MONITOR_ARM.collarMin);
      expect(collar).toBeLessThanOrEqual(MONITOR_ARM.collarMax);
    }
  });
});

describe("MONITOR_VESA: o ponto VESA de cada monitor confere com o painel do GLB", () => {
  it("tem todos os monitores da família", () => {
    expect(Object.keys(MONITOR_VESA).sort()).toEqual([...MONITOR_MODEL_IDS].sort());
  });

  it.each(MONITOR_MODEL_IDS)("%s: altura do centro do painel e traseira da carcaça (até 1 mm)", (id) => {
    const { min, max } = meshBounds(gltfOf(id), `${id}_body`);
    const { y, z } = MONITOR_VESA[id];
    expect(Math.abs(((min[1] ?? 0) + (max[1] ?? 0)) / 2 - y)).toBeLessThan(MM);
    expect(Math.abs((min[2] ?? 0) - z)).toBeLessThan(MM);
    // O centro do painel fica no eixo do monitor.
    expect(Math.abs(((min[0] ?? 0) + (max[0] ?? 0)) / 2)).toBeLessThan(MM);
  });
});

describe("peças do braço no catálogo", () => {
  const manual = JSON.parse(readFileSync(path.join(process.cwd(), "data", "catalog", "manual.json"), "utf8")) as {
    produtos: { id: string; categoria: string; nome: string; modelo_3d_id: string | null; params_3d: { cor?: string } }[];
  };

  it("o simples e o duplo, pelos ids fixos da montagem, com o modelo e o preto da paleta", () => {
    for (const kind of ["single", "double"] as const) {
      const product = manual.produtos.find((candidate) => candidate.id === MONITOR_ARM_PRODUCT_IDS[kind]);
      expect(product?.categoria, kind).toBe("monitor_arm");
      expect(product?.modelo_3d_id, kind).toBe(MONITOR_ARM_MODEL_OF[kind]);
      expect(product?.params_3d.cor, kind).toBe("#1e1f24");
    }
    expect(manual.produtos.filter((product) => product.categoria === "monitor_arm").map((product) => product.nome)).toEqual([
      "Braço articulado simples",
      "Braço articulado duplo",
    ]);
  });
});
