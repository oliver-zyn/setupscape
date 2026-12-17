import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CASE_MODEL_IDS, type CaseModelId } from "@/lib/models/case-models";
import { CASE_SOCKETS } from "@/lib/models/interior-sockets";
import { parseModelManifest } from "@/lib/models/manifest";
import { findModel } from "@/lib/models/params";
import { CASE_SIZES, CASE_STYLES, caseModelOfShape, type CaseShape } from "@/lib/pieces/options";
import { interiorLayout, layoutModelIds, type InteriorLayout, type InteriorPart } from "./interior-layout";
import type { ItemOf } from "./schema";

type PcItem = ItemOf<"pc">;

const MANIFEST = (() => {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

/** O PC de cada gabinete, pelo tamanho e pelo estilo. */
const SHAPES: CaseShape[] = [
  ...CASE_SIZES.filter((tamanho) => tamanho !== "medio").map((tamanho) => ({ tamanho })),
  ...CASE_STYLES.map((estilo) => ({ tamanho: "medio" as const, estilo })),
];
const SHAPE_OF: Readonly<Record<CaseModelId, CaseShape>> = Object.fromEntries(
  SHAPES.map((shape) => [caseModelOfShape(shape), shape]),
) as Record<CaseModelId, CaseShape>;

function pcOf(caseId: CaseModelId, fields: Partial<PcItem> = {}): PcItem {
  return { slot: "pc", ...SHAPE_OF[caseId], ...fields } as PcItem;
}

function part(layout: InteriorLayout, key: string): InteriorPart {
  const found = layout.parts.find((candidate) => candidate.key === key);
  if (!found) throw new Error(`sem a peça ${key}`);
  return found;
}

function keys(layout: InteriorLayout): string[] {
  return layout.parts.map((candidate) => candidate.key);
}

const GPU = { placa_de_video: { ventoinhas: 2 } } as const;

describe("interiorLayout: o padrão de cada gabinete", () => {
  it("todos os gabinetes têm forma no painel", () => {
    expect(Object.keys(SHAPE_OF).sort()).toEqual([...CASE_MODEL_IDS].sort());
  });

  it("todos os modelos de todos os gabinetes estão no manifesto", () => {
    const variants: Partial<PcItem>[] = [
      { ...GPU },
      { placa_de_video: { ventoinhas: 1, turbina: true, montagem: "vertical" }, interior: { cabos: {} } },
      { placa_de_video: { ventoinhas: 3 }, interior: { cooler: { tipo: "water_cooler" }, memoria: { pentes: 4, rgb: false }, cabos: {} } },
      { interior: { cooler: { tipo: "torre_dupla" }, ventoinhas: { rgb: false } } },
    ];
    for (const caseId of CASE_MODEL_IDS) {
      for (const fields of variants) {
        for (const id of layoutModelIds(interiorLayout(pcOf(caseId, fields)))) {
          expect(findModel(MANIFEST, id), `${caseId}: ${id}`).not.toBeNull();
        }
      }
    }
  });

  it("a torre média clássica: ATX, torre, 2 pentes (slots 2 e 4), fonte, ventoinhas da frente e de trás", () => {
    const layout = interiorLayout(pcOf("pc_case_mid", GPU));
    expect(keys(layout)).toEqual([
      "board",
      "cooler",
      "ram-2",
      "ram-4",
      "psu",
      "fan-socket_fan_front_1",
      "fan-socket_fan_front_2",
      "fan-socket_fan_front_3",
      "fan-socket_fan_rear",
      "gpu",
    ]);
    expect(part(layout, "board")).toMatchObject({ modelId: "mb_atx", position: CASE_SOCKETS.pc_case_mid.socket_mb_atx, color: "#1e1f24" });
    expect(part(layout, "cooler")).toMatchObject({ modelId: "cooler_tower" });
    expect(part(layout, "ram-2").modelId).toBe("ram_stick_rgb");
    expect(part(layout, "psu")).toMatchObject({ modelId: "psu_atx", position: CASE_SOCKETS.pc_case_mid.socket_psu });
    expect(part(layout, "fan-socket_fan_rear")).toMatchObject({ modelId: "fan_120_rgb", rotation: [-Math.PI / 2, 0, 0, "XYZ"] });
    expect(layout.hoses).toEqual([]);
    expect(layout.hiddenNodes).toEqual(["pc_case_mid_lod_interior"]);
  });

  it("o compacto: ITX, cooler baixo, fonte SFX, sem ventoinhas", () => {
    const layout = interiorLayout(pcOf("case_compact"));
    expect(keys(layout)).toEqual(["board", "cooler", "ram-1", "ram-2", "psu"]);
    expect(part(layout, "board").modelId).toBe("mb_itx");
    expect(part(layout, "cooler").modelId).toBe("cooler_low");
    expect(part(layout, "psu").modelId).toBe("psu_sfx");
  });

  it("o panorâmico: sem fonte à vista, ventoinhas no piso (as do gabinete) e no topo; esconde as part_fan", () => {
    const layout = interiorLayout(pcOf("case_panoramic", { ventoinhas: 2 }));
    expect(keys(layout).filter((key) => key.startsWith("fan-"))).toEqual([
      "fan-socket_fan_top_1",
      "fan-socket_fan_top_2",
      "fan-socket_fan_top_3",
      "fan-socket_fan_rear",
      "fan-socket_fan_bottom_1",
      "fan-socket_fan_bottom_2",
    ]);
    expect(keys(layout)).not.toContain("psu");
    expect(part(layout, "fan-socket_fan_bottom_1").rotation).toEqual([Math.PI, 0, 0, "XYZ"]);
    expect(layout.hiddenNodes).toEqual(["case_panoramic_lod_interior", "part_fan_1", "part_fan_2", "part_fan_3"]);
  });

  it("a frente do full leva ventoinhas de 140 mm; sem RGB, as sem anel", () => {
    const layout = interiorLayout(pcOf("case_full", { interior: { ventoinhas: { rgb: false, cor: "#f1f1f1" } } }));
    expect(part(layout, "fan-socket_fan_front_1")).toMatchObject({ modelId: "fan_140", color: "#f1f1f1" });
    expect(part(layout, "fan-socket_fan_top_1").modelId).toBe("fan_120");
  });
});

describe("interiorLayout: a placa de vídeo", () => {
  it("no slot, o socket_pcie da GPU cai no slot da placa, 2,4 mm mais perto da placa que o socket_gpu de longe", () => {
    for (const caseId of CASE_MODEL_IDS) {
      const layout = interiorLayout(pcOf(caseId, GPU));
      const gpu = part(layout, "gpu");
      const far = CASE_SOCKETS[caseId].socket_gpu ?? [0, 0, 0];
      expect(gpu.rotation).toEqual([0, -Math.PI / 2, 0, "XYZ"]);
      // A altura é a do slot da placa (o socket_gpu de longe não segue placa nenhuma).
      expect(gpu.position[0] - far[0], caseId).toBeCloseTo(0.0024, 5);
      expect(gpu.position[2], caseId).toBeCloseTo(far[2], 5);
    }
  });

  it("na vertical, com o riser no socket_gpu_vertical; o mini não tem e fica no slot", () => {
    const vertical = { placa_de_video: { ventoinhas: 3, montagem: "vertical" } } as const;
    const layout = interiorLayout(pcOf("case_full", vertical));
    expect(part(layout, "riser").position).toEqual(CASE_SOCKETS.case_full.socket_gpu_vertical);
    expect(part(layout, "gpu")).toMatchObject({ modelId: "gpu_3fan", rotation: [0, -Math.PI / 2, -Math.PI / 2, "ZYX"] });
    expect(keys(interiorLayout(pcOf("case_mini", vertical)))).not.toContain("riser");
  });

  it("a cor, o RGB e a turbina", () => {
    const layout = interiorLayout(
      pcOf("pc_case_mid", { placa_de_video: { ventoinhas: 1, turbina: true, cor: "#f1f1f1", rgb: false } }),
    );
    expect(part(layout, "gpu")).toMatchObject({ modelId: "gpu_blower", color: "#f1f1f1", rgbOff: true });
  });

  it("sem placa de vídeo, nem a GPU nem o cabo dela", () => {
    const layout = interiorLayout(pcOf("pc_case_mid", { interior: { cabos: {} } }));
    expect(keys(layout)).not.toContain("gpu");
    expect(keys(layout)).toContain("cable-24pin");
    expect(keys(layout)).not.toContain("cable-pcie");
  });
});

describe("interiorLayout: water cooler", () => {
  it("o radiador no teto tira as ventoinhas do topo; as mangueiras vão da bomba ao radiador", () => {
    const layout = interiorLayout(pcOf("case_full", { interior: { cooler: { tipo: "water_cooler", bomba: "tela" } } }));
    expect(part(layout, "cooler")).toMatchObject({
      modelId: "aio_pump",
      parts: { part_pump_ring: false, part_pump_screen: true },
    });
    expect(part(layout, "radiator")).toMatchObject({
      modelId: "aio_rad_360",
      position: CASE_SOCKETS.case_full.socket_rad_top,
      rotation: [0, 0, 0, "XYZ"],
    });
    expect(keys(layout).filter((key) => key.startsWith("fan-socket_fan_top"))).toEqual([]);
    expect(layout.hoses).toHaveLength(2);
    for (const hose of layout.hoses) {
      expect(hose).toHaveLength(5);
      // Começa na bomba (embaixo) e termina no radiador (no teto).
      expect(hose[0]?.[1]).toBeLessThan(hose[4]?.[1] ?? 0);
      // O meio afasta da placa, para o vidro (-X).
      expect(hose[2]?.[0]).toBeLessThan(Math.min(hose[0]?.[0] ?? 0, hose[4]?.[0] ?? 0));
    }
  });

  it("na frente, de pé; no mini, a segunda do topo também sai", () => {
    const layout = interiorLayout(
      pcOf("case_mini", { interior: { cooler: { tipo: "water_cooler", radiador: 120, rgb: false } } }),
    );
    expect(part(layout, "radiator")).toMatchObject({
      modelId: "aio_rad_120",
      position: CASE_SOCKETS.case_mini.socket_rad_front,
      rotation: [Math.PI / 2, Math.PI, 0, "XYZ"],
      rgbOff: true,
    });
    expect(keys(layout).filter((key) => key.startsWith("fan-"))).toEqual(["fan-socket_fan_top_1", "fan-socket_fan_rear"]);
  });
});

describe("interiorLayout: memória e cabos", () => {
  it("4 pentes sem RGB, brancos", () => {
    const layout = interiorLayout(pcOf("pc_case_mid", { interior: { memoria: { pentes: 4, rgb: false, cor: "#f1f1f1" } } }));
    expect(keys(layout).filter((key) => key.startsWith("ram-"))).toEqual(["ram-1", "ram-2", "ram-3", "ram-4"]);
    expect(part(layout, "ram-3")).toMatchObject({ modelId: "ram_stick", color: "#f1f1f1" });
  });

  it("o cabo PCIe começa no conector da GPU e desce até o piso do gabinete", () => {
    const layout = interiorLayout(pcOf("pc_case_mid", { ...GPU, interior: { cabos: { cor: "#ff3d3d" } } }));
    const cable = part(layout, "cable-pcie");
    expect(cable).toMatchObject({ modelId: "cable_pcie", color: "#ff3d3d" });
    const foot = cable.nodes?.find((node) => node.node === "cable_pcie_foot");
    expect((cable.position[1] + (foot?.y ?? 0))).toBeCloseTo(CASE_SOCKETS.pc_case_mid.socket_floor?.[1] ?? 0, 5);
    expect(cable.nodes?.find((node) => node.node === "cable_pcie_drop")?.scaleY).toBeGreaterThan(0);
  });

  it("nos estreitos, o cabo em L; na vertical, o cabo vertical; GPU de um conector desloca 11,5 mm", () => {
    const cables = { interior: { cabos: {} } };
    expect(part(interiorLayout(pcOf("case_mini", { ...GPU, ...cables })), "cable-pcie").modelId).toBe("cable_pcie_angled");
    const vertical = interiorLayout(pcOf("case_full", { placa_de_video: { ventoinhas: 2, montagem: "vertical" }, ...cables }));
    expect(part(vertical, "cable-pcie").modelId).toBe("cable_pcie_vertical");
    const two = part(interiorLayout(pcOf("pc_case_mid", { placa_de_video: { ventoinhas: 2 }, ...cables })), "cable-pcie");
    const one = part(interiorLayout(pcOf("pc_case_mid", { placa_de_video: { ventoinhas: 1 }, ...cables })), "cable-pcie");
    // A de 1 ventoinha é 10 cm mais curta: o conector fica mais para trás, e o cabo anda meio plugue para a ponta.
    expect(one.position[2] - two.position[2]).toBeCloseTo(-0.1 + 0.0115, 4);
  });
});
