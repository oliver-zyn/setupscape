import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ModelEntry } from "@/lib/models/manifest";
import { clearModelGltf, DRACO_DECODER_PATH, preloadModels } from "./gltf";

const preload = vi.hoisted(() => vi.fn());
const clear = vi.hoisted(() => vi.fn());
vi.mock("@react-three/drei", () => ({
  useGLTF: Object.assign(vi.fn(), { preload, clear }),
}));

const THREE_DRACO_DIR = path.join(
  process.cwd(),
  "node_modules",
  "three",
  "examples",
  "jsm",
  "libs",
  "draco",
  "gltf",
);

function model(id: string): ModelEntry {
  return {
    id,
    file: `${id}.glb`,
    category: "desk",
    triangles: 156,
    size_kb: 3.6,
    dimensions_m: { x: 1.2, y: 0.75, z: 0.6 },
    params: { color: true, scale_axes: [], parts: [] },
    sockets: [],
  };
}

afterEach(() => {
  preload.mockReset();
  clear.mockReset();
});

describe("clearModelGltf", () => {
  it("tira do cache do useGLTF só o GLB dado", () => {
    clearModelGltf("/models/pc_case_mid.glb");
    expect(clear.mock.calls).toEqual([["/models/pc_case_mid.glb"]]);
  });
});

describe("preloadModels", () => {
  it("baixa cada modelo dado com o Draco local", () => {
    preloadModels([model("desk_120"), model("room_basic")]);
    expect(preload.mock.calls).toEqual([
      ["/models/desk_120.glb", DRACO_DECODER_PATH],
      ["/models/room_basic.glb", DRACO_DECODER_PATH],
    ]);
  });

  it("pula as peças sem modelo", () => {
    preloadModels([null, model("desk_120"), null]);
    expect(preload.mock.calls).toEqual([["/models/desk_120.glb", DRACO_DECODER_PATH]]);
  });

  it("não baixa nada sem modelos", () => {
    preloadModels([]);
    preloadModels([null, null]);
    expect(preload).not.toHaveBeenCalled();
  });
});

describe("DRACO_DECODER_PATH", () => {
  it("é uma pasta do próprio site, sem CDN", () => {
    expect(DRACO_DECODER_PATH).toMatch(/^\/[a-z_]+\/$/);
  });

  it.each(["draco_decoder.js", "draco_decoder.wasm", "draco_wasm_wrapper.js"])(
    "serve %s igual ao do three instalado",
    (file) => {
      const served = path.join(process.cwd(), "public", DRACO_DECODER_PATH, file);
      expect(readFileSync(served).equals(readFileSync(path.join(THREE_DRACO_DIR, file)))).toBe(
        true,
      );
    },
  );
});
