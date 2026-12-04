import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createEmptyScene } from "@/lib/scene/schema";
import { PAINT_MATERIAL_NAME } from "./contract";
import { parseModelManifest, type ModelManifest } from "./manifest";
import { findModel } from "./params";

const PUBLIC_DIR = path.join(process.cwd(), "public");
const MODELS_DIR = path.join(PUBLIC_DIR, "models");
const DRACO_EXTENSION = "KHR_draco_mesh_compression";

const GLB_MAGIC = 0x46546c67; // "glTF"
const JSON_CHUNK = 0x4e4f534a; // "JSON"

interface GltfJson {
  asset?: { version?: string };
  extensionsUsed?: string[];
  materials?: { name?: string }[];
  nodes?: { name?: string }[];
}

/** Lê só o bloco JSON do GLB: nomes de materiais e objetos, sem decodificar malhas. */
function readGlbJson(file: string): GltfJson {
  const buffer = readFileSync(path.join(MODELS_DIR, file));
  if (buffer.length < 20 || buffer.readUInt32LE(0) !== GLB_MAGIC) {
    throw new Error(`${file} não é um GLB`);
  }
  if (buffer.readUInt32LE(4) !== 2) {
    throw new Error(`${file} não é glTF 2`);
  }
  if (buffer.readUInt32LE(8) !== buffer.length) {
    throw new Error(`${file} com tamanho errado no cabeçalho`);
  }
  if (buffer.readUInt32LE(16) !== JSON_CHUNK) {
    throw new Error(`${file} sem bloco JSON no início`);
  }
  const length = buffer.readUInt32LE(12);
  return JSON.parse(buffer.subarray(20, 20 + length).toString("utf8")) as GltfJson;
}

function namesWithPrefix(items: { name?: string }[] | undefined, prefix: string) {
  return (items ?? [])
    .map((item) => item.name ?? "")
    .filter((name) => name.startsWith(prefix))
    .sort();
}

function loadRealManifest(): ModelManifest {
  const raw: unknown = JSON.parse(
    readFileSync(path.join(MODELS_DIR, "manifest.json"), "utf8"),
  );
  const result = parseModelManifest(raw);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.manifest;
}

const manifest = loadRealManifest();
const present = manifest.models.filter((model) =>
  existsSync(path.join(MODELS_DIR, model.file)),
);

describe.each(present.map((model) => [model.id, model] as const))(
  "GLB %s confere com o manifesto",
  (_id, model) => {
    it("é glTF 2.0 binário", () => {
      expect(readGlbJson(model.file).asset?.version).toBe("2.0");
    });

    it("tem paint_main se e só se params.color", () => {
      const materials = (readGlbJson(model.file).materials ?? []).map(
        (material) => material.name,
      );
      expect(materials.includes(PAINT_MATERIAL_NAME)).toBe(model.params.color);
    });

    it("lista em params.parts exatamente os objetos part_*", () => {
      expect(namesWithPrefix(readGlbJson(model.file).nodes, "part_")).toEqual(
        [...model.params.parts].sort(),
      );
    });

    it("lista em sockets exatamente os empties socket_*", () => {
      expect(namesWithPrefix(readGlbJson(model.file).nodes, "socket_")).toEqual(
        [...model.sockets].sort(),
      );
    });
  },
);

describe("decodificador Draco local", () => {
  it("existe em public/draco quando algum GLB usa Draco", () => {
    const usesDraco = present.some((model) =>
      (readGlbJson(model.file).extensionsUsed ?? []).includes(DRACO_EXTENSION),
    );
    const files = ["draco_decoder.js", "draco_decoder.wasm", "draco_wasm_wrapper.js"];
    const missing = files.filter(
      (file) => !existsSync(path.join(PUBLIC_DIR, "draco", file)),
    );
    expect(usesDraco ? missing : []).toEqual([]);
  });
});

describe("cena padrão com o manifesto real", () => {
  const scene = createEmptyScene();

  it("acha a mesa e ela é da categoria desk", () => {
    expect(findModel(manifest, scene.mesa.modelo)?.category).toBe("desk");
  });

  it("usa o quarto do manifesto só se ele for da categoria room", () => {
    const room = findModel(manifest, scene.quarto.modelo);
    expect(room === null || room.category === "room").toBe(true);
  });
});
