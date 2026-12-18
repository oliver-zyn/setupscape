import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { glowKindOf } from "@/lib/scene/lighting";
import { BASE_CASE_MODEL, CASE_MODEL_IDS, CASE_MODELS, caseModelOf } from "./case-models";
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
  mesh?: number;
  children?: number[];
  translation?: [number, number, number];
}

interface GltfJson {
  nodes: GltfNode[];
  meshes: { primitives: { material?: number }[] }[];
  materials: { name?: string }[];
}

/** Só o bloco JSON do GLB: nomes, nós e materiais, sem decodificar malhas. */
function readGlbJson(file: string): GltfJson {
  const buffer = readFileSync(path.join(MODELS_DIR, file));
  const length = buffer.readUInt32LE(12);
  return JSON.parse(buffer.subarray(20, 20 + length).toString("utf8")) as GltfJson;
}

function nodeNamed(gltf: GltfJson, name: string): GltfNode {
  const node = gltf.nodes.find((candidate) => candidate.name === name);
  if (!node) throw new Error(`sem o nó ${name}`);
  return node;
}

/** Nomes dos materiais das malhas do nó e dos filhos dele. */
function materialsUnder(gltf: GltfJson, node: GltfNode): string[] {
  const own =
    node.mesh === undefined
      ? []
      : (gltf.meshes[node.mesh]?.primitives ?? []).map((primitive) =>
          primitive.material === undefined ? "" : (gltf.materials[primitive.material]?.name ?? ""),
        );
  const children = (node.children ?? []).flatMap((index) => {
    const child = gltf.nodes[index];
    return child ? materialsUnder(gltf, child) : [];
  });
  return [...own, ...children];
}

function modelOf(id: string) {
  const model = findModel(MANIFEST, id);
  if (!model) throw new Error(`${id} fora do manifesto`);
  return model;
}

describe("CASE_MODELS: a tabela da família de gabinetes", () => {
  it("tem o pc_case_mid e os seis tipos documentados, todos no manifesto como pc_case com socket_gpu", () => {
    expect(BASE_CASE_MODEL).toBe("pc_case_mid");
    for (const id of CASE_MODEL_IDS) {
      const model = modelOf(id);
      expect(model.category, id).toBe("pc_case");
      expect(model.sockets, id).toContain("socket_gpu");
      expect(model.params.parts, id).toEqual(expect.arrayContaining(["part_glass_panel", "part_side_panel"]));
    }
  });

  it.each(CASE_MODEL_IDS)("%s: as medidas são as do dimensions_m do manifesto", (id) => {
    const { x, y, z } = modelOf(id).dimensions_m;
    const { width, height, depth } = CASE_MODELS[id];
    expect([width, height, depth]).toEqual([x, y, z]);
  });

  it("GPU máxima de docs/MODELOS_3D.md, por modelo", () => {
    expect(Object.fromEntries(CASE_MODEL_IDS.map((id) => [id, CASE_MODELS[id].maxGpuLength]))).toEqual({
      pc_case_mid: 0.4,
      case_mid_mesh: 0.39,
      case_mid_glass: 0.37,
      case_panoramic: 0.4,
      case_compact: 0.31,
      case_mini: 0.35,
      case_full: 0.42,
    });
  });

  it.each(CASE_MODEL_IDS)("%s: a GPU máxima, do socket_gpu para a frente, fica dentro do gabinete", (id) => {
    const socket = nodeNamed(readGlbJson(modelOf(id).file), "socket_gpu").translation;
    const { depth, maxGpuLength } = CASE_MODELS[id];
    expect(socket).toBeDefined();
    // A GPU corre para +Z (frente) a partir da ponta do suporte traseiro.
    expect((socket?.[2] ?? Number.NaN) + maxGpuLength).toBeLessThanOrEqual(depth / 2);
  });

  it("caseModelOf: só os ids da família", () => {
    expect(caseModelOf("case_full")).toBe(CASE_MODELS.case_full);
    expect(caseModelOf("pc_case_open")).toBeUndefined();
    expect(caseModelOf(null)).toBeUndefined();
    expect(caseModelOf(undefined)).toBeUndefined();
  });
});

describe("partes dos gabinetes novos", () => {
  const withFans = CASE_MODEL_IDS.filter((id) => modelOf(id).params.parts.includes("part_fan_1"));

  it("as três ventoinhas que o site esconde ficam no case_mid_glass, no case_panoramic e no case_full", () => {
    expect(withFans).toEqual(["case_mid_glass", "case_panoramic", "case_full"]);
    for (const id of withFans) {
      expect(modelOf(id).params.parts, id).toEqual(
        expect.arrayContaining(["part_fan_1", "part_fan_2", "part_fan_3"]),
      );
    }
  });

  it.each(withFans)("%s: o anel de cada part_fan_N é emissive_rgb, que o site acende à noite", (id) => {
    const gltf = readGlbJson(modelOf(id).file);
    for (const part of ["part_fan_1", "part_fan_2", "part_fan_3"]) {
      const glows = materialsUnder(gltf, nodeNamed(gltf, part)).map(glowKindOf);
      expect(glows, `${id} ${part}`).toContain("rgb");
    }
  });

  it("a frente de madeira é parte só do case_mid_mesh", () => {
    expect(CASE_MODEL_IDS.filter((id) => modelOf(id).params.parts.includes("part_front_wood"))).toEqual([
      "case_mid_mesh",
    ]);
  });
});
