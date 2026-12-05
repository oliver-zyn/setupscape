import { CATEGORIES, SEARCHABLE_CATEGORY_IDS, type CategoryId } from "@/lib/catalog/categories";
import type { MainSlotId } from "@/lib/scene/edit";
import type { SlotId } from "@/lib/scene/slots";

/**
 * Categorias que a busca do slot oferece, na ordem do catálogo: uma por slot,
 * exceto nos extras, que ganham abas. As peças do `config` do PC (processador,
 * placa de vídeo etc.) ficam de fora: o slot do PC escolhe só o gabinete e
 * cada peça interna tem cartão próprio (`pc-config.ts`). O braço do monitor
 * (categoria `hidden`) nunca aparece: entra pelo suporte do monitor.
 */
export function searchCategoriesForSlot(slot: SlotId): CategoryId[] {
  return SEARCHABLE_CATEGORY_IDS.filter(
    (id) => CATEGORIES[id].slot === slot && CATEGORIES[id].pcConfigKey === undefined,
  );
}

/** A categoria que um slot de item único escolhe (no PC, o gabinete). */
export function mainSlotCategory(slot: MainSlotId): CategoryId {
  const [categoria] = searchCategoriesForSlot(slot);
  if (!categoria) {
    throw new Error(`slot sem categoria no catálogo: ${slot}`);
  }
  return categoria;
}

/** Nome da categoria no meio da frase: "placa de vídeo", "memória RAM". */
export function categoryName(categoria: CategoryId): string {
  const { label } = CATEGORIES[categoria];
  return `${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}
