import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { MAX_SEARCH_LIMIT, type CatalogRepository } from "@/lib/catalog/repository";
import { itemProductIds, sceneProductIds } from "@/lib/panel/scene-products";
import { resolvePresetScene } from "./equivalent";
import type { Preset, ResolvedPreset } from "./schema";
import { presetSwatch } from "./swatch";

/**
 * Os modelos com o catálogo de agora: cada peça que saiu vira a equivalente
 * (`resolvePresetScene`), e cada modelo leva as peças da cena para o cache
 * do navegador (a cena desenha no clique, sem esperar a API). Só pagina a
 * categoria de uma peça que saiu do catálogo; com todas lá, uma leitura por id.
 */
export async function resolvePresets(
  presets: readonly Preset[],
  catalog: CatalogRepository,
): Promise<ResolvedPreset[]> {
  const ids = [...new Set(presets.flatMap((preset) => itemProductIds(preset.cena.itens)))];
  const found = new Map((await catalog.getByIds(ids)).map((product) => [product.id, toPublicProduct(product)]));
  const missingCategories = new Set(
    presets.flatMap((preset) =>
      itemProductIds(preset.cena.itens).flatMap((id) => {
        const piece = preset.pecas[id];
        return found.has(id) || piece === undefined ? [] : [piece.categoria];
      }),
    ),
  );
  const candidates = new Map<CategoryId, PublicProduct[]>();
  for (const categoria of missingCategories) {
    candidates.set(categoria, await listCategory(catalog, categoria));
  }

  const equivalents = new Map([...candidates.values()].flat().map((product) => [product.id, product]));

  return Promise.all(
    presets.map(async (preset) => {
      const { scene } = resolvePresetScene(preset.cena, preset.pecas, {
        byId: (id) => found.get(id),
        candidates: (categoria) => candidates.get(categoria) ?? [],
      });
      const ids = sceneProductIds(scene);
      // Peças já lidas (ou listadas como equivalentes) não voltam ao catálogo.
      const known = (id: string) => found.get(id) ?? equivalents.get(id);
      const unknown = ids.filter((id) => known(id) === undefined);
      const extra = new Map((await catalog.getByIds(unknown)).map((product) => [product.id, toPublicProduct(product)]));
      const produtos = ids.flatMap((id) => {
        const product = known(id) ?? extra.get(id);
        return product === undefined ? [] : [product];
      });
      return {
        id: preset.id,
        nome: preset.nome,
        descricao: preset.descricao,
        luz: preset.luz,
        cena: scene,
        produtos,
        amostra: presetSwatch(scene),
      };
    }),
  );
}

/** Todas as peças da categoria, página a página da busca sem texto. */
async function listCategory(catalog: CatalogRepository, categoria: CategoryId): Promise<PublicProduct[]> {
  const products: PublicProduct[] = [];
  for (let offset = 0; ; offset += MAX_SEARCH_LIMIT) {
    const page = await catalog.search({ categoria, limite: MAX_SEARCH_LIMIT, offset });
    products.push(...page.produtos.map(toPublicProduct));
    if (offset + page.limite >= page.total || page.produtos.length === 0) return products;
  }
}
