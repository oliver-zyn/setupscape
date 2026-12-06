// Só servidor: resolve os modelos com o catálogo, uma vez por repositório.
import "server-only";
import type { CatalogRepository } from "@/lib/catalog/repository";
import { resolvePresets } from "./load";
import { PRESETS } from "./presets";
import type { ResolvedPreset } from "./schema";

const resolved = new WeakMap<CatalogRepository, Promise<ResolvedPreset[]>>();

/**
 * Os modelos prontos para o editor. O catálogo não muda enquanto o
 * repositório vive, então a resolução fica guardada por repositório; se
 * falhar, a lista sai vazia (o editor abre sem "Começar de um modelo") e a
 * próxima página tenta de novo.
 */
export async function loadPresets(catalog: CatalogRepository): Promise<ResolvedPreset[]> {
  let pending = resolved.get(catalog);
  if (pending === undefined) {
    pending = resolvePresets(PRESETS, catalog);
    resolved.set(catalog, pending);
  }
  try {
    return await pending;
  } catch (error) {
    resolved.delete(catalog);
    console.error("não deu para carregar os modelos de um clique", error);
    return [];
  }
}
