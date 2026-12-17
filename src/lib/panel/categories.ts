import { CATEGORIES, type CategoryId } from "@/lib/pieces/categories";
import type { MainSlotId } from "@/lib/scene/edit";

/** A categoria que cada slot de item único põe na cena (no PC, o gabinete). */
export const SLOT_CATEGORY: Readonly<Record<MainSlotId, CategoryId>> = {
  pc: "pc_case",
  monitor: "monitor",
  teclado: "keyboard",
  mouse: "mouse",
  tapete: "deskmat",
  cadeira: "chair",
};

/** Nome da categoria no meio da frase: "placa de vídeo", "mousepad ou desk mat". */
export function categoryName(categoria: CategoryId): string {
  const { label } = CATEGORIES[categoria];
  return `${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}
