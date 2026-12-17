import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CASE_MODEL_IDS } from "./case-models";
import { CASE_SOCKETS, INTERIOR_PART_SOCKETS, socketOf, type SocketTable } from "./interior-sockets";

const MODELS_DIR = path.join(process.cwd(), "public", "models");

interface GltfNode {
  name?: string;
  translation?: [number, number, number];
  rotation?: number[];
  scale?: number[];
}

/** Os empties `socket_*` do GLB, pela translação (só o bloco JSON, sem decodificar malhas). */
function glbSockets(id: string): Record<string, readonly number[]> {
  const buffer = readFileSync(path.join(MODELS_DIR, `${id}.glb`));
  const length = buffer.readUInt32LE(12);
  const { nodes } = JSON.parse(buffer.subarray(20, 20 + length).toString("utf8")) as { nodes: GltfNode[] };
  return Object.fromEntries(
    nodes
      .filter((node) => node.name?.startsWith("socket_"))
      .map((node) => {
        expect(node.rotation, `${id} ${node.name} sem giro`).toBeUndefined();
        expect(node.scale, `${id} ${node.name} sem escala`).toBeUndefined();
        return [node.name as string, node.translation ?? [0, 0, 0]];
      }),
  );
}

function expectSameSockets(id: string, table: SocketTable) {
  const glb = glbSockets(id);
  expect(Object.keys(table).sort(), id).toEqual(Object.keys(glb).sort());
  for (const [name, position] of Object.entries(table)) {
    position.forEach((value, axis) => expect(value, `${id} ${name}[${axis}]`).toBeCloseTo(glb[name]?.[axis] ?? NaN, 5));
  }
}

describe("tabela dos encaixes do interior", () => {
  it.each(CASE_MODEL_IDS)("%s: os mesmos encaixes e posições do GLB", (id) => {
    expectSameSockets(id, CASE_SOCKETS[id]);
  });

  it.each(Object.keys(INTERIOR_PART_SOCKETS))("%s: os mesmos encaixes e posições do GLB", (id) => {
    expectSameSockets(id, INTERIOR_PART_SOCKETS[id as keyof typeof INTERIOR_PART_SOCKETS]);
  });

  it("acha o encaixe do gabinete e o da peça; o que não existe dá undefined", () => {
    expect(socketOf("pc_case_mid", "socket_psu")).toEqual([-0.001, 0.026, -0.2095]);
    expect(socketOf("mb_itx", "socket_ram_2")).toEqual([-0.0101, -0.078, 0.1445]);
    expect(socketOf("mb_itx", "socket_ram_3")).toBeUndefined();
    expect(socketOf("case_panoramic", "socket_psu")).toBeUndefined();
  });
});
