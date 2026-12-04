import { readFileSync } from "node:fs";
import path from "node:path";
import { Group, Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
  DESK_ANCHORS,
  type SlotAnchor,
  type Vec3,
} from "@/lib/scene/anchors";
import { GPU_ROTATION_Y, GPU_SOCKET } from "@/lib/scene/assembly";
import { findSocketPosition } from "./sockets";

/** Modelo com o empty dentro de um nó intermediário, como sai do GLB. */
function modelWithSocket(): Group {
  const root = new Group();
  const body = new Group();
  body.position.set(0, 0.1, 0);
  const socket = new Object3D();
  socket.name = "socket_gpu";
  socket.position.set(0.05, 0.14, -0.2);
  body.add(socket);
  root.add(body);
  return root;
}

describe("findSocketPosition", () => {
  it("acha o empty pelo nome, em relação à origem do modelo", () => {
    const position = findSocketPosition(modelWithSocket(), "socket_gpu", [1, 1, 1]);
    expect(position?.[0]).toBeCloseTo(0.05, 6);
    expect(position?.[1]).toBeCloseTo(0.24, 6);
    expect(position?.[2]).toBeCloseTo(-0.2, 6);
  });

  it("leva o encaixe para onde ele fica no modelo escalado", () => {
    const position = findSocketPosition(modelWithSocket(), "socket_gpu", [2, 0.5, 1.5]);
    expect(position?.[0]).toBeCloseTo(0.1, 6);
    expect(position?.[1]).toBeCloseTo(0.12, 6);
    expect(position?.[2]).toBeCloseTo(-0.3, 6);
  });

  it("ignora onde o modelo de origem está na cena", () => {
    const root = modelWithSocket();
    root.position.set(5, 5, 5);
    root.scale.set(3, 3, 3);
    const position = findSocketPosition(root, "socket_gpu", [1, 1, 1]);
    expect(position?.[0]).toBeCloseTo(0.05, 6);
    expect(position?.[1]).toBeCloseTo(0.24, 6);
  });

  it("devolve null sem o empty", () => {
    expect(findSocketPosition(modelWithSocket(), "socket_extra", [1, 1, 1])).toBeNull();
  });
});

interface GltfNode {
  name?: string;
  translation?: number[];
  rotation?: number[];
  scale?: number[];
  children?: number[];
}

/**
 * Só a árvore de nós do GLB (nome e TRS), lida do bloco JSON, sem decodificar
 * as malhas Draco: basta para achar os empties.
 */
function readGlbNodes(file: string): Group {
  const buffer = readFileSync(file);
  const jsonLength = buffer.readUInt32LE(12);
  const gltf = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString("utf8")) as {
    nodes: GltfNode[];
    scene?: number;
    scenes: { nodes: number[] }[];
  };
  const build = (index: number): Object3D => {
    const node = gltf.nodes[index] ?? {};
    const object = new Object3D();
    object.name = node.name ?? "";
    if (node.translation) object.position.fromArray(node.translation);
    if (node.rotation) object.quaternion.fromArray(node.rotation);
    if (node.scale) object.scale.fromArray(node.scale);
    for (const child of node.children ?? []) object.add(build(child));
    return object;
  };
  const root = new Group();
  for (const index of gltf.scenes[gltf.scene ?? 0]?.nodes ?? []) {
    root.add(build(index));
  }
  return root;
}

const CASE_GLB = path.join(process.cwd(), "public", "models", "pc_case_mid.glb");
/** Comprimento (X) e altura da placa (Z) da `gpu_3fan`; espessura em +Y. */
const GPU_LENGTH = 0.3;
const GPU_HEIGHT = 0.121;
const CASE_SIZE: Vec3 = [0.21, 0.45, 0.45];

/**
 * Monta como a cena: grupo do item (posição do encaixe, espelhado em X) →
 * grupo no `socket_gpu` (fora da escala do gabinete) → GPU girada em Y.
 */
function mountGpu(anchor: SlotAnchor, caseScale: Vec3) {
  const position = findSocketPosition(readGlbNodes(CASE_GLB), GPU_SOCKET, caseScale);
  if (!position) {
    throw new Error("o pc_case_mid.glb não tem o socket_gpu");
  }
  const item = new Group();
  item.position.set(...anchor.position);
  item.scale.set(-1, 1, 1);
  const mount = new Group();
  mount.position.set(...position);
  mount.rotation.y = GPU_ROTATION_Y;
  const gpu = new Object3D();
  mount.add(gpu);
  item.add(mount);
  item.updateMatrixWorld(true);
  const origin = gpu.getWorldPosition(new Vector3());
  /** Para onde vai, no mundo, um eixo da GPU. */
  const axis = (x: number, y: number, z: number) =>
    gpu.localToWorld(new Vector3(x, y, z)).sub(origin);
  return { socket: position, item, gpu, origin, axis };
}

function expectVector(actual: Vector3, expected: Vec3) {
  expect(actual.x).toBeCloseTo(expected[0], 6);
  expect(actual.y).toBeCloseTo(expected[1], 6);
  expect(actual.z).toBeCloseTo(expected[2], 6);
}

describe("GPU no gabinete espelhado (pc_case_mid.glb real)", () => {
  it.each([
    ["na mesa", DESK_ANCHORS.desk_120.pc],
    ["no chão", DESK_ANCHORS.desk_120.pcFloor],
  ])("%s: a origem da GPU fica no socket_gpu espelhado em X", (_label, anchor) => {
    const { socket, origin } = mountGpu(anchor, [1, 1, 1]);
    const [x, y, z] = anchor.position;
    expectVector(origin, [x - socket[0], y + socket[1], z + socket[2]]);
  });

  it("a placa corre da traseira para a frente (+Z), deitada, com a frente (+Z dela) virada para o vidro", () => {
    const { item, axis } = mountGpu(DESK_ANCHORS.desk_120.pcFloor, [1, 1, 1]);
    expectVector(axis(1, 0, 0), [0, 0, 1]);
    expectVector(axis(0, 1, 0), [0, 1, 0]);
    // O vidro fica na lateral -X do modelo; o espelho leva os dois para +X (câmera 3/4).
    const glassSide = item.localToWorld(new Vector3(-1, 0, 0)).sub(item.getWorldPosition(new Vector3()));
    expectVector(glassSide, [1, 0, 0]);
    expectVector(axis(0, 0, 1), [glassSide.x, glassSide.y, glassSide.z]);
  });

  it("a placa inteira fica dentro do gabinete", () => {
    const anchor = DESK_ANCHORS.desk_120.pcFloor;
    const { gpu } = mountGpu(anchor, [1, 1, 1]);
    const [x, y, z] = anchor.position;
    const corners = [0, GPU_LENGTH].flatMap((along) =>
      [-GPU_HEIGHT / 2, GPU_HEIGHT / 2].map((across) => gpu.localToWorld(new Vector3(along, 0, across))),
    );
    for (const corner of corners) {
      expect(Math.abs(corner.x - x)).toBeLessThan(CASE_SIZE[0] / 2);
      expect(corner.y - y).toBeGreaterThan(0);
      expect(corner.y - y).toBeLessThan(CASE_SIZE[1]);
      expect(Math.abs(corner.z - z)).toBeLessThan(CASE_SIZE[2] / 2);
    }
  });

  it("não herda a escala do gabinete: só o espelho, e o encaixe acompanha o gabinete escalado", () => {
    const scale: Vec3 = [1.2, 1.3, 1.1];
    const plain = mountGpu(DESK_ANCHORS.desk_120.pc, [1, 1, 1]);
    const scaled = mountGpu(DESK_ANCHORS.desk_120.pc, scale);
    expectVector(new Vector3(...scaled.socket), [
      plain.socket[0] * scale[0],
      plain.socket[1] * scale[1],
      plain.socket[2] * scale[2],
    ]);
    for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const) {
      expect(scaled.axis(x, y, z).length()).toBeCloseTo(1, 6);
    }
    expect(scaled.gpu.matrixWorld.determinant()).toBeCloseTo(-1, 6);
  });
});
