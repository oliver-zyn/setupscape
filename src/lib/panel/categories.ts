import { CATEGORIES, CATEGORY_IDS, type CategoryId } from "@/lib/catalog/categories";
import type { SlotId } from "@/lib/scene/slots";

/**
 * Categorias que a busca do slot oferece, na ordem do catálogo: uma por slot,
 * exceto nos extras, que ganham abas. As peças do `config` do PC (processador,
 * placa de vídeo etc.) ficam de fora: o slot do PC escolhe só o gabinete e as
 * peças internas têm painel próprio (T20).
 */
export function searchCategoriesForSlot(slot: SlotId): CategoryId[] {
  return CATEGORY_IDS.filter(
    (id) => CATEGORIES[id].slot === slot && CATEGORIES[id].pcConfigKey === undefined,
  );
}
