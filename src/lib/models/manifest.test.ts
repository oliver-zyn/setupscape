import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseModelManifest } from "./manifest";

const MODELS_DIR = path.join(process.cwd(), "public", "models");

function entry(overrides: Record<string, unknown> = {}) {
  return {
    id: "monitor_27_flat",
    file: "monitor_27_flat.glb",
    category: "monitor",
    triangles: 140,
    size_kb: 3.8,
    dimensions_m: { x: 0.615, y: 0.466, z: 0.19 },
    params: { color: true, scale_axes: ["x", "y"], parts: ["part_stand"] },
    sockets: [],
    ...overrides,
  };
}

function manifest(models: unknown[] = [entry()]) {
  return { version: 1, models };
}

function parseError(input: unknown): string {
  const result = parseModelManifest(input);
  if (result.ok) {
    throw new Error("esperava um manifesto inválido");
  }
  return result.error;
}

describe("parseModelManifest", () => {
  it("aceita um manifesto no formato do contrato", () => {
    const result = parseModelManifest(manifest());
    expect(result).toEqual({ ok: true, manifest: manifest() });
  });

  it("aceita manifesto sem modelos", () => {
    expect(parseModelManifest(manifest([])).ok).toBe(true);
  });

  it("descarta chaves que o contrato não prevê", () => {
    const result = parseModelManifest({
      ...manifest([entry({ author: "kit", params: { ...entry().params, extra: 1 } })]),
      generated_at: "hoje",
    });
    expect(result).toEqual({ ok: true, manifest: manifest() });
  });

  it("recusa versão diferente de 1", () => {
    expect(parseError({ version: 2, models: [] })).toMatch(/^version: /);
  });

  it("recusa o que não é objeto, com mensagem legível", () => {
    expect(parseError(null)).toMatch(/objeto/);
    expect(parseError("manifesto")).toMatch(/objeto/);
  });

  it("aponta o caminho do problema em pt-BR", () => {
    const error = parseError(manifest([entry(), entry({ id: "keyboard_full", file: "keyboard_full.glb", category: "teclado" })]));
    expect(error).toMatch(/^models\[1\]\.category: /);
    expect(error).toMatch(/inválid/);
  });

  it("recusa arquivo diferente de <id>.glb", () => {
    expect(parseError(manifest([entry({ file: "../segredo.glb" })]))).toBe(
      'models[0].file: arquivo inválido: o modelo "monitor_27_flat" usa "monitor_27_flat.glb"',
    );
  });

  it("recusa id fora do padrão snake_case", () => {
    expect(parseError(manifest([entry({ id: "Monitor-27", file: "Monitor-27.glb" })]))).toMatch(
      /^models\[0\]\.id: id de modelo inválido/,
    );
  });

  it("recusa ids repetidos", () => {
    expect(parseError(manifest([entry(), entry()]))).toBe(
      'models[1].id: id repetido: "monitor_27_flat"',
    );
  });

  it("recusa eixo de escala desconhecido ou repetido", () => {
    const params = entry().params;
    expect(parseError(manifest([entry({ params: { ...params, scale_axes: ["w"] } })]))).toMatch(
      /^models\[0\]\.params\.scale_axes\[0\]: /,
    );
    expect(parseError(manifest([entry({ params: { ...params, scale_axes: ["x", "x"] } })]))).toBe(
      "models[0].params.scale_axes: eixo repetido em scale_axes",
    );
  });

  it("recusa parte e encaixe fora do prefixo", () => {
    const params = entry().params;
    expect(parseError(manifest([entry({ params: { ...params, parts: ["stand"] } })]))).toBe(
      "models[0].params.parts[0]: parte inválida: use o nome do objeto part_*",
    );
    expect(parseError(manifest([entry({ sockets: ["gpu"] })]))).toBe(
      "models[0].sockets[0]: encaixe inválido: use o nome do empty socket_*",
    );
  });

  it("recusa medidas e contagens inválidas", () => {
    expect(parseError(manifest([entry({ dimensions_m: { x: 0, y: 1, z: 1 } })]))).toMatch(
      /^models\[0\]\.dimensions_m\.x: /,
    );
    expect(parseError(manifest([entry({ triangles: 1.5 })]))).toMatch(/^models\[0\]\.triangles: /);
  });

  it("resume muitos erros numa linha", () => {
    const broken = Array.from({ length: 8 }, () => entry({ category: "x" }));
    const error = parseError(manifest(broken));
    expect(error.split("; ")).toHaveLength(6);
    expect(error).toMatch(/e mais \d+ erros$/);
  });
});

describe("public/models/manifest.json", () => {
  const raw: unknown = JSON.parse(
    readFileSync(path.join(MODELS_DIR, "manifest.json"), "utf8"),
  );
  const result = parseModelManifest(raw);

  it("segue o contrato de docs/MODELOS_3D.md", () => {
    expect(result.ok ? null : result.error).toBeNull();
  });

  it("aponta só para GLBs que existem na pasta", () => {
    const models = result.ok ? result.manifest.models : [];
    const missing = models.filter(
      (model) => !existsSync(path.join(MODELS_DIR, model.file)),
    );
    expect(missing.map((model) => model.file)).toEqual([]);
  });

  it("tem a mesa desk_120 que a cena usa", () => {
    const ids = result.ok ? result.manifest.models.map((model) => model.id) : [];
    expect(ids).toContain("desk_120");
  });
});
