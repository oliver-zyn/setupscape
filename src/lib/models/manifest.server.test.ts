import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadModelManifest } from "./manifest.server";

vi.mock("server-only", () => ({}));

const readFile = vi.hoisted(() => vi.fn<(file: string) => Promise<string>>());
vi.mock("node:fs/promises", () => ({ readFile }));

const MANIFEST_PATH = path.join(process.cwd(), "public", "models", "manifest.json");

const VALID = {
  version: 1,
  models: [
    {
      id: "desk_120",
      file: "desk_120.glb",
      category: "desk",
      triangles: 156,
      size_kb: 3.6,
      dimensions_m: { x: 1.2, y: 0.75, z: 0.6 },
      params: { color: true, scale_axes: ["x", "z"], parts: [] },
      sockets: ["socket_monitor"],
    },
  ],
};

afterEach(() => {
  vi.restoreAllMocks();
  readFile.mockReset();
});

describe("loadModelManifest", () => {
  it("lê o manifesto da pasta pública e valida", async () => {
    readFile.mockResolvedValue(JSON.stringify(VALID));
    await expect(loadModelManifest()).resolves.toEqual(VALID);
    expect(readFile).toHaveBeenCalledWith(MANIFEST_PATH, "utf8");
  });

  it("aceita o manifesto real do repositório", async () => {
    const actual =
      await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
    readFile.mockImplementation((file) => actual.readFile(file, "utf8"));
    const manifest = await loadModelManifest();
    expect(manifest?.models.some((model) => model.id === "desk_120")).toBe(true);
  });

  it("devolve null e avisa quando o arquivo não existe", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    readFile.mockRejectedValue(new Error("ENOENT: no such file or directory"));
    await expect(loadModelManifest()).resolves.toBeNull();
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/manifesto não encontrado.*ENOENT.*caixas genéricas/),
    );
  });

  it("devolve null e registra JSON quebrado", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    readFile.mockResolvedValue("{ version: 1");
    await expect(loadModelManifest()).resolves.toBeNull();
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/JSON inválido/));
  });

  it("devolve null e registra o motivo quando sai do contrato", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { ...VALID, models: [{ ...VALID.models[0], file: "outro.glb" }] };
    readFile.mockResolvedValue(JSON.stringify(broken));
    await expect(loadModelManifest()).resolves.toBeNull();
    expect(error).toHaveBeenCalledWith(
      expect.stringMatching(/fora do contrato.*models\[0\]\.file: arquivo inválido/),
    );
  });
});
