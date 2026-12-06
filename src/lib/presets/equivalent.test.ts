import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { loadCatalogProducts } from "@/lib/catalog/file-repository";
import { createMemoryCatalogRepository } from "@/lib/catalog/memory-repository";
import type { Product } from "@/lib/catalog/product";
import { itemProductIds, sceneProductIds } from "@/lib/panel/scene-products";
import { createEmptyScene, SceneSchema, type Scene } from "@/lib/scene/schema";
import { findEquivalent, resolvePresetScene, type PresetCatalog } from "./equivalent";
import { resolvePresets } from "./load";
import { PRESETS } from "./presets";
import type { PresetPiece } from "./schema";
import { presetSwatch } from "./swatch";

function product(id: string, categoria: CategoryId, modelo: string, specs: PublicProduct["specs"] = {}, cor?: string): PublicProduct {
  return { id, categoria, nome: id, marca: "Genérica", specs, modelo_3d_id: modelo, params_3d: cor ? { cor } : {} };
}

describe("findEquivalent", () => {
  const monitor: PresetPiece = {
    categoria: "monitor",
    modelo_3d_id: "monitor_27_flat",
    specs: { tamanho_pol: 27, proporcao: "16:9" },
    cor: "#f1f1f1",
  };

  it("fica na mesma categoria e no mesmo modelo, com o tamanho mais perto", () => {
    const candidates = [
      product("curvo-27", "monitor", "monitor_27_curved", { tamanho_pol: 27, proporcao: "16:9" }, "#f1f1f1"),
      product("plano-32", "monitor", "monitor_27_flat", { tamanho_pol: 32, proporcao: "16:9" }, "#f1f1f1"),
      product("plano-26", "monitor", "monitor_27_flat", { tamanho_pol: 26.5, proporcao: "16:9" }, "#1e1f24"),
      product("gabinete", "pc_case", "monitor_27_flat", { tamanho_pol: 27 }),
    ];
    expect(findEquivalent(monitor, candidates)?.id).toBe("plano-26");
  });

  it("no empate das specs, a mesma cor; depois, o menor id", () => {
    const specs = { tamanho_pol: 27, proporcao: "16:9" };
    const candidates = [
      product("b-preto", "monitor", "monitor_27_flat", specs, "#1e1f24"),
      product("c-branco", "monitor", "monitor_27_flat", specs, "#f1f1f1"),
      product("d-branco", "monitor", "monitor_27_flat", specs, "#f1f1f1"),
    ];
    expect(findEquivalent(monitor, candidates)?.id).toBe("c-branco");
    expect(findEquivalent(monitor, [...candidates].reverse())?.id).toBe("c-branco");
    expect(findEquivalent({ ...monitor, cor: undefined }, candidates)?.id).toBe("b-preto");
  });

  it("pula as tomadas e devolve null sem candidata", () => {
    const candidates = [product("unico", "monitor", "monitor_27_flat", { tamanho_pol: 27 })];
    expect(findEquivalent(monitor, candidates, new Set(["unico"]))).toBeNull();
    expect(findEquivalent(monitor, [])).toBeNull();
  });
});

describe("resolvePresetScene", () => {
  const roxo = PRESETS.find((preset) => preset.id === "roxo-sonhador")!;
  let products: Product[] = [];

  beforeAll(async () => {
    products = await loadCatalogProducts(path.join(process.cwd(), "data", "catalog"));
  });

  /** O catálogo real sem os ids de `gone`, como se tivessem saído dele. */
  function catalogWithout(gone: readonly string[]): PresetCatalog {
    const kept = products.filter((entry) => !gone.includes(entry.id)).map(toPublicProduct);
    const byId = new Map(kept.map((entry) => [entry.id, entry]));
    return {
      byId: (id) => byId.get(id),
      candidates: (categoria) => kept.filter((entry) => entry.categoria === categoria),
    };
  }

  it("com todas as peças no catálogo, a cena fica igual", () => {
    const { scene, replaced, removed } = resolvePresetScene(roxo.cena, roxo.pecas, catalogWithout([]));
    expect(scene).toEqual(roxo.cena);
    expect(replaced.size).toBe(0);
    expect(removed).toEqual([]);
  });

  it("cada id que saiu vira uma equivalente da mesma categoria e modelo, sempre a mesma", () => {
    const gone = itemProductIds(roxo.cena.itens);
    const catalog = catalogWithout(gone);
    const first = resolvePresetScene(roxo.cena, roxo.pecas, catalog);
    const second = resolvePresetScene(roxo.cena, roxo.pecas, catalogWithout(gone));
    expect(second.scene).toEqual(first.scene);
    // Sem outra peça do mesmo modelo no catálogo (a planta pendente é única), a peça sai.
    const alone = gone.filter((id) => {
      const piece = roxo.pecas[id]!;
      return catalog.candidates(piece.categoria).every((entry) => entry.modelo_3d_id !== piece.modelo_3d_id);
    });
    expect(alone).toEqual(["planta-pendente"]);
    expect(first.removed).toEqual(alone);
    expect(SceneSchema.safeParse(first.scene).success).toBe(true);
    expect(first.scene.itens.map((item) => item.produto_id)).not.toContain("planta-pendente");
    expect(first.scene.itens).toHaveLength(roxo.cena.itens.length - alone.length);
    for (const id of gone.filter((entry) => !alone.includes(entry))) {
      const piece = roxo.pecas[id]!;
      const equivalent = catalog.byId(first.replaced.get(id) ?? "");
      expect(equivalent, id).toBeDefined();
      expect(equivalent?.categoria, id).toBe(piece.categoria);
      expect(equivalent?.modelo_3d_id, id).toBe(piece.modelo_3d_id);
    }
    // Os extras não se repetem, e o resto da cena (luz, mesa, prateleira) fica.
    const extras = first.scene.itens.filter((item) => item.slot === "extra").map((item) => item.produto_id);
    expect(new Set(extras).size).toBe(extras.length);
    expect({ ...first.scene, itens: [] }).toEqual({ ...roxo.cena, itens: [] });
  });

  it("o monitor que saiu vira um do mesmo tamanho e da mesma cor", () => {
    const monitorId = roxo.cena.itens.find((item) => item.slot === "monitor")!.produto_id;
    const catalog = catalogWithout([monitorId]);
    const { replaced } = resolvePresetScene(roxo.cena, roxo.pecas, catalog);
    const equivalent = catalog.byId(replaced.get(monitorId) ?? "");
    expect(equivalent?.specs.tamanho_pol).toBe(27);
    expect(equivalent?.params_3d.cor).toBe("#f1f1f1");
  });

  it("sem equivalente, a peça sai e o resto fica", () => {
    const chair = roxo.cena.itens.find((item) => item.slot === "cadeira")!.produto_id;
    const empty: PresetCatalog = { ...catalogWithout([chair]), candidates: () => [] };
    const { scene, removed } = resolvePresetScene(roxo.cena, roxo.pecas, empty);
    expect(removed).toEqual([chair]);
    expect(scene.itens).toEqual(roxo.cena.itens.filter((item) => item.slot !== "cadeira"));
  });

  it("as peças de dentro do PC também caem na equivalente ou saem", () => {
    const scene: Scene = {
      ...createEmptyScene(),
      itens: [{ slot: "pc", produto_id: "gabinete", config: { gpu: "gpu-velha", armazenamento: ["ssd-velho"] } }],
    };
    const catalog: PresetCatalog = {
      byId: (id) => (id === "gabinete" || id === "gpu-nova" ? product(id, "gpu", "gpu_card") : undefined),
      candidates: (categoria) => (categoria === "gpu" ? [product("gpu-nova", "gpu", "gpu_card")] : []),
    };
    const pieces: Record<string, PresetPiece> = {
      gabinete: { categoria: "pc_case", modelo_3d_id: "pc_case_mid" },
      "gpu-velha": { categoria: "gpu", modelo_3d_id: "gpu_card" },
      "ssd-velho": { categoria: "storage", modelo_3d_id: "ssd" },
    };
    const resolved = resolvePresetScene(scene, pieces, catalog);
    expect(resolved.scene.itens).toEqual([{ slot: "pc", produto_id: "gabinete", config: { gpu: "gpu-nova" } }]);
    expect(resolved.removed).toEqual(["ssd-velho"]);
  });
});

describe("resolvePresets", () => {
  it("com o repositório, cada modelo leva a cena, as peças dela e a amostra", async () => {
    const products = await loadCatalogProducts(path.join(process.cwd(), "data", "catalog"));
    const resolved = await resolvePresets(PRESETS, createMemoryCatalogRepository(products));
    expect(resolved.map((preset) => preset.id)).toEqual(PRESETS.map((preset) => preset.id));
    for (const [index, preset] of resolved.entries()) {
      expect(preset.cena).toEqual(PRESETS[index]!.cena);
      expect(preset.produtos.map((entry) => entry.id).sort()).toEqual([...sceneProductIds(preset.cena)].sort());
      expect(preset.amostra).toEqual(presetSwatch(preset.cena));
    }
  });

  it("um id que saiu do repositório vira a equivalente, achada na busca da categoria", async () => {
    const products = await loadCatalogProducts(path.join(process.cwd(), "data", "catalog"));
    const roxo = PRESETS.find((preset) => preset.id === "roxo-sonhador")!;
    const chair = roxo.cena.itens.find((item) => item.slot === "cadeira")!.produto_id;
    const repository = createMemoryCatalogRepository(products.filter((entry) => entry.id !== chair));
    const [resolved] = await resolvePresets([roxo], repository);
    const swapped = resolved!.cena.itens.find((item) => item.slot === "cadeira")!.produto_id;
    expect(swapped).not.toBe(chair);
    expect(resolved!.produtos.find((entry) => entry.id === swapped)?.modelo_3d_id).toBe("chair_gaming");
  });
});

describe("presetSwatch", () => {
  it("parede, luz do quarto, mesa e destaque, sem repetir, até quatro", () => {
    const roxo = PRESETS.find((preset) => preset.id === "roxo-sonhador")!;
    expect(presetSwatch(roxo.cena)).toEqual(["#4b4470", "#8b5cf6", "#f1f1f1", "#2e2350"]);
    expect(presetSwatch(createEmptyScene())).toEqual([createEmptyScene().quarto.cor_parede, "#f1f1f1"]);
  });
});
