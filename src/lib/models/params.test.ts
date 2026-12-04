import { describe, expect, it } from "vitest";
import { SCALE_MAX, SCALE_MIN } from "./contract";
import type { ModelEntry, ModelManifest } from "./manifest";
import {
  acceptsColor,
  findModel,
  modelUrl,
  resolvePartVisibility,
  resolveScale,
} from "./params";

function model(
  id: string,
  params: Partial<ModelEntry["params"]> = {},
): ModelEntry {
  return {
    id,
    file: `${id}.glb`,
    category: "pc_case",
    triangles: 312,
    size_kb: 7.3,
    dimensions_m: { x: 0.21, y: 0.45, z: 0.45 },
    params: { color: true, scale_axes: [], parts: [], ...params },
    sockets: [],
  };
}

const CASE = model("pc_case_mid", {
  scale_axes: ["x", "y", "z"],
  parts: ["part_glass_panel", "part_side_panel"],
});
const MONITOR = model("monitor_27_flat", { scale_axes: ["x", "y"] });
const MANIFEST: ModelManifest = { version: 1, models: [CASE, MONITOR] };

describe("findModel", () => {
  it("acha a entrada pelo id", () => {
    expect(findModel(MANIFEST, "monitor_27_flat")).toBe(MONITOR);
  });

  it("devolve null sem o modelo, sem id ou sem manifesto", () => {
    expect(findModel(MANIFEST, "room_basic")).toBeNull();
    expect(findModel(MANIFEST, null)).toBeNull();
    expect(findModel(MANIFEST, "")).toBeNull();
    expect(findModel(null, "pc_case_mid")).toBeNull();
  });

  it("só acha pelo id exato, sem prefixo nem maiúsculas", () => {
    expect(findModel(MANIFEST, "monitor_27")).toBeNull();
    expect(findModel(MANIFEST, "Monitor_27_flat")).toBeNull();
    expect(findModel(MANIFEST, " monitor_27_flat")).toBeNull();
  });

  it("devolve null com manifesto sem modelos", () => {
    expect(findModel({ version: 1, models: [] }, "pc_case_mid")).toBeNull();
  });
});

describe("modelUrl", () => {
  it("aponta para a pasta pública dos modelos", () => {
    expect(modelUrl(CASE)).toBe("/models/pc_case_mid.glb");
  });
});

describe("acceptsColor", () => {
  it("segue params.color do manifesto", () => {
    expect(acceptsColor(CASE)).toBe(true);
    expect(acceptsColor(model("poster_frame", { color: false }))).toBe(false);
  });
});

describe("resolveScale", () => {
  it("fica em 1 sem escala", () => {
    expect(resolveScale(CASE, undefined)).toEqual([1, 1, 1]);
    expect(resolveScale(CASE, {})).toEqual([1, 1, 1]);
  });

  it("aplica os eixos permitidos", () => {
    expect(resolveScale(CASE, { x: 1.2, y: 0.9, z: 1.1 })).toEqual([1.2, 0.9, 1.1]);
  });

  it("ignora eixo que o modelo não deixa esticar", () => {
    expect(resolveScale(MONITOR, { x: 1.3, y: 1.1, z: 2 })).toEqual([1.3, 1.1, 1]);
    expect(resolveScale(model("chair_gaming"), { x: 2 })).toEqual([1, 1, 1]);
  });

  it("limita valores absurdos à faixa sensata", () => {
    expect(resolveScale(CASE, { x: 100, y: 0.01, z: -1 })).toEqual([
      SCALE_MAX,
      SCALE_MIN,
      SCALE_MIN,
    ]);
    expect(resolveScale(CASE, { x: SCALE_MAX, y: SCALE_MIN })).toEqual([
      SCALE_MAX,
      SCALE_MIN,
      1,
    ]);
  });

  it("troca valor não finito por 1", () => {
    expect(
      resolveScale(CASE, { x: Number.NaN, y: Infinity, z: -Infinity }),
    ).toEqual([1, 1, 1]);
  });

  it("nunca zera nem espelha: zero e negativos viram o mínimo", () => {
    expect(resolveScale(CASE, { x: 0, y: -0, z: -0.5 })).toEqual([
      SCALE_MIN,
      SCALE_MIN,
      SCALE_MIN,
    ]);
  });

  it("deixa em 1 o eixo bloqueado mesmo com valor inválido nele", () => {
    expect(resolveScale(MONITOR, { z: Number.NaN })).toEqual([1, 1, 1]);
    expect(resolveScale(MONITOR, { x: 2, z: -3 })).toEqual([2, 1, 1]);
  });

  it("passa sem mudar valores logo dentro da faixa", () => {
    expect(resolveScale(CASE, { x: 0.26, y: 3.99, z: 1 })).toEqual([0.26, 3.99, 1]);
  });
});

describe("resolvePartVisibility", () => {
  it("deixa todas as partes visíveis por padrão", () => {
    expect(resolvePartVisibility(CASE, undefined)).toEqual({
      part_glass_panel: true,
      part_side_panel: true,
    });
  });

  it("esconde só a parte pedida", () => {
    expect(resolvePartVisibility(CASE, { part_side_panel: false })).toEqual({
      part_glass_panel: true,
      part_side_panel: false,
    });
  });

  it("ignora partes que o modelo não tem", () => {
    expect(
      resolvePartVisibility(CASE, { part_stand: false, part_glass_panel: true }),
    ).toEqual({ part_glass_panel: true, part_side_panel: true });
    expect(resolvePartVisibility(MONITOR, { part_stand: false })).toEqual({});
  });

  it("não lê chaves herdadas do protótipo", () => {
    const inherited = Object.create({ part_glass_panel: false }) as Record<
      string,
      boolean
    >;
    expect(resolvePartVisibility(CASE, inherited)).toEqual({
      part_glass_panel: true,
      part_side_panel: true,
    });
  });

  it("aceita objeto sem protótipo, como o de um JSON sanitizado", () => {
    const partes = Object.assign(Object.create(null) as Record<string, boolean>, {
      part_glass_panel: false,
    });
    expect(resolvePartVisibility(CASE, partes)).toEqual({
      part_glass_panel: false,
      part_side_panel: true,
    });
  });

  it("esconde todas quando pedido e não altera o objeto recebido", () => {
    const partes = Object.freeze({ part_glass_panel: false, part_side_panel: false });
    expect(resolvePartVisibility(CASE, partes)).toEqual({
      part_glass_panel: false,
      part_side_panel: false,
    });
    expect(resolvePartVisibility(CASE, {})).toEqual({
      part_glass_panel: true,
      part_side_panel: true,
    });
  });
});
