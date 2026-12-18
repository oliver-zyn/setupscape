/** Miniaturas da galeria em `public/setups-prontos`, geradas por `scripts/miniaturas-setups-prontos.mjs`. */
const THUMBNAIL_DIR = "setups-prontos";

/** O `id` da miniatura do quarto vazio. */
export const EMPTY_THUMBNAIL_ID = "vazio";

/** Largura e altura das miniaturas, em px (a proporção do cartão da galeria). */
export const THUMBNAIL_SIZE = { width: 480, height: 300 } as const;

export function presetThumbnail(id: string): string {
  return `/${THUMBNAIL_DIR}/${id}.webp`;
}
