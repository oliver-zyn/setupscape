/**
 * As miniaturas da galeria de setups prontos: imagens estáticas
 * versionadas em `public/setups-prontos`, uma por setup pronto (pelo `id`) e
 * a do quarto vazio ("Montar do zero"). Quem gera é o
 * `scripts/miniaturas-setups-prontos.mjs`, com o app rodando.
 */
export const THUMBNAIL_DIR = "setups-prontos";

/** O `id` da miniatura do quarto vazio. */
export const EMPTY_THUMBNAIL_ID = "vazio";

/** Largura e altura das miniaturas, em px (a proporção do cartão da galeria). */
export const THUMBNAIL_SIZE = { width: 480, height: 300 } as const;

/** O caminho público da miniatura de um setup pronto (ou do quarto vazio). */
export function presetThumbnail(id: string): string {
  return `/${THUMBNAIL_DIR}/${id}.webp`;
}
