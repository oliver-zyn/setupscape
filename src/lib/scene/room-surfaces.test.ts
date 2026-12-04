import { readFileSync } from "node:fs";
import path from "node:path";
import { Color } from "three";
import { describe, expect, it } from "vitest";
import { PAINT_MATERIAL_NAME } from "@/lib/models/contract";
import { ROOM } from "./anchors";
import {
  ROOM_BASEBOARD,
  ROOM_FLOOR_FINISH,
  ROOM_TRIM_FINISH,
  ROOM_WALL_ROUGHNESS,
  SURROUND_BASEBOARDS,
  SURROUND_PATCHES,
  SURROUND_REACH,
  type SurfaceFinish,
} from "./room-surfaces";

const ROOM_GLB = path.join(process.cwd(), "public", "models", "room_basic.glb");
const FLOOR_MESH = "room_basic_floor_baseboard";
const WALLS_MESH = "room_basic_walls";

interface GltfMaterial {
  name?: string;
  pbrMetallicRoughness?: {
    baseColorFactor?: number[];
    metallicFactor?: number;
    roughnessFactor?: number;
  };
}

interface GltfJson {
  materials: GltfMaterial[];
  meshes: { name?: string; primitives: { attributes: { POSITION: number }; material?: number }[] }[];
  accessors: { min?: number[]; max?: number[] }[];
}

/** O bloco JSON do GLB (vem logo depois do cabeçalho de 12 bytes e do cabeçalho do bloco). */
function readGlbJson(file: string): GltfJson {
  const buffer = readFileSync(file);
  const length = buffer.readUInt32LE(12);
  return JSON.parse(buffer.subarray(20, 20 + length).toString("utf8")) as GltfJson;
}

const gltf = readGlbJson(ROOM_GLB);

function material(name: string): GltfMaterial {
  const found = gltf.materials.find((entry) => entry.name === name);
  if (!found) throw new Error(`room_basic.glb sem o material ${name}`);
  return found;
}

/**
 * Caixa (mínimo e máximo, já no sistema do site: os objetos não têm
 * transformação) das primitivas com o material dado, só na malha dada.
 */
function boundsOf(materialName: string, meshName: string): { min: number[]; max: number[] } {
  const index = gltf.materials.findIndex((entry) => entry.name === materialName);
  const accessors = gltf.meshes
    .filter((mesh) => mesh.name === meshName)
    .flatMap((mesh) => mesh.primitives)
    .filter((primitive) => primitive.material === index)
    .map((primitive) => gltf.accessors[primitive.attributes.POSITION]!);
  return {
    min: [0, 1, 2].map((axis) => Math.min(...accessors.map((accessor) => accessor.min![axis]!))),
    max: [0, 1, 2].map((axis) => Math.max(...accessors.map((accessor) => accessor.max![axis]!))),
  };
}

/** A cor do site (sRGB) em linear, como o glTF guarda e o three.js usa. */
function linear(hex: string): number[] {
  const color = new Color(hex);
  return [color.r, color.g, color.b];
}

function expectFinish(name: string, finish: SurfaceFinish) {
  const pbr = material(name).pbrMetallicRoughness;
  const [r, g, b] = pbr?.baseColorFactor ?? [];
  const [lr, lg, lb] = linear(finish.color);
  expect(r).toBeCloseTo(lr!, 3);
  expect(g).toBeCloseTo(lg!, 3);
  expect(b).toBeCloseTo(lb!, 3);
  expect(pbr?.roughnessFactor).toBeCloseTo(finish.roughness, 5);
  expect(pbr?.metallicFactor ?? 1).toBe(0);
}

describe("a continuação do quarto segue o room_basic.glb (sem emenda)", () => {
  it("chão no mesmo acabamento do room_basic_floor", () => {
    expectFinish("room_basic_floor", ROOM_FLOOR_FINISH);
  });

  it("rodapé no mesmo acabamento do room_basic_trim", () => {
    expectFinish("room_basic_trim", ROOM_TRIM_FINISH);
  });

  it("paredes com a mesma aspereza do paint_main, sem metal", () => {
    const pbr = material(PAINT_MATERIAL_NAME).pbrMetallicRoughness;
    expect(pbr?.roughnessFactor).toBeCloseTo(ROOM_WALL_ROUGHNESS, 5);
    expect(pbr?.metallicFactor ?? 1).toBe(0);
  });

  it("o chão do GLB termina onde a continuação começa, com a face de cima em y = 0", () => {
    const { min, max } = boundsOf("room_basic_floor", FLOOR_MESH);
    expect(min[0]).toBeCloseTo(ROOM.leftWallX, 4);
    expect(max[0]).toBeCloseTo(ROOM.leftWallX + ROOM.width, 4);
    expect(min[2]).toBeCloseTo(ROOM.backWallZ, 4);
    expect(max[2]).toBeCloseTo(ROOM.backWallZ + ROOM.depth, 4);
    expect(max[1]).toBeCloseTo(0, 4);
  });

  it("as paredes do GLB terminam na altura e nas bordas onde a continuação começa", () => {
    const { max } = boundsOf(PAINT_MATERIAL_NAME, WALLS_MESH);
    expect(max[0]).toBeCloseTo(ROOM.leftWallX + ROOM.width, 4);
    expect(max[1]).toBeCloseTo(ROOM.wallHeight, 4);
    expect(max[2]).toBeCloseTo(ROOM.backWallZ + ROOM.depth, 4);
  });

  it("o rodapé continuado tem a altura do rodapé do GLB", () => {
    // O rodapé divide a malha com o chão; a moldura da janela usa o mesmo material.
    const { max } = boundsOf("room_basic_trim", FLOOR_MESH);
    expect(max[1]).toBeCloseTo(ROOM_BASEBOARD.height, 4);
    for (const { position, size } of SURROUND_BASEBOARDS) {
      expect(position[1] + size[1] / 2).toBeCloseTo(ROOM_BASEBOARD.height, 6);
      expect(position[1] - size[1] / 2).toBeCloseTo(0, 6);
    }
  });
});

describe("SURROUND_PATCHES", () => {
  it("vai do quarto até o alcance, para a direita, para a frente e para cima", () => {
    const right = ROOM.leftWallX + ROOM.width + SURROUND_REACH;
    const front = ROOM.backWallZ + ROOM.depth + SURROUND_REACH;
    const top = ROOM.wallHeight + SURROUND_REACH;
    const floors = SURROUND_PATCHES.filter((patch) => patch.kind === "floor");
    const walls = SURROUND_PATCHES.filter((patch) => patch.kind === "wall");
    expect(floors).toHaveLength(2);
    expect(walls).toHaveLength(4);
    expect(Math.max(...floors.map(({ position, size }) => position[0] + size[0] / 2))).toBeCloseTo(right, 6);
    expect(Math.max(...floors.map(({ position, size }) => position[2] + size[1] / 2))).toBeCloseTo(front, 6);
    expect(Math.max(...walls.map(({ position, size }) => position[1] + size[1] / 2))).toBeCloseTo(top, 6);
  });
});
