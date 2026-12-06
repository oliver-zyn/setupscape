import type { ModelManifest } from "@/lib/models/manifest";
import type { SlotAnchor, Vec3 } from "./anchors";
import {
  productOf,
  resolveBody,
  withColor,
  type ItemBody,
  type ItemOf,
  type ProductLookup,
} from "./assembly-body";
import { toNanometer, type TopRect } from "./desks";
import type { Scene } from "./schema";

/**
 * O apoio de pulso (`apoio_pulso` do teclado), por funções puras: na frente
 * do teclado, no mesmo x, da largura dele, no tampo ou sobre o desk mat (a
 * regra dos +3 mm, em `raiseOverDeskmat`). As medidas seguem o STYLE_KIT
 * ("Rodada 3b: quarto vestido e apoio de pulso", `wrist_rest`).
 */

/** A peça do catálogo (`data/catalog/manual.json`) que a montagem usa. */
export const WRIST_REST_PRODUCT_ID = "apoio-de-pulso";

/** Chave do apoio na montagem (fica no slot do teclado: o clique abre o grupo dele). */
export const WRIST_REST_KEY = "teclado:apoio_pulso";

/** O `wrist_rest` sem escala: largura (x), altura (y) e fundo (z). */
export const WRIST_REST_SIZE = { width: 0.44, height: 0.02, depth: 0.08 } as const;

/** Folga entre a borda da frente do teclado e a de trás do apoio. */
export const WRIST_REST_GAP = 0.003;

/** Escala x: do teclado 60% (0,29 m) ao completo (0,44 m); os cantos não entortam nessa faixa. */
export const WRIST_REST_SCALE = { min: 0.66, max: 1 } as const;

/** Por que o apoio não aparece: sem teclado desenhado ou sem espaço até a borda da frente da mesa. */
export type WristRestBlocker = "sem_teclado" | "espaco";

/** Onde o apoio fica (pedido ou não) ou por que não cabe. */
export type WristRestLayout =
  | { blocker: null; position: Vec3; scaleX: number }
  | { blocker: WristRestBlocker };

const EPSILON = 1e-9;

/**
 * O apoio na frente do teclado (`keyboardAt`, com as medidas já escaladas
 * em `keyboardSize`): centro em z = z do teclado + fundo / 2 + folga + fundo
 * do apoio / 2, no mesmo x e na altura do tampo; escala x = largura do
 * teclado / 0,44, entre 0,66 e 1. Se a borda da frente passa da do tampo
 * (`top`), não cabe.
 */
export function placeWristRest(
  keyboardAt: SlotAnchor | null,
  keyboardSize: Vec3 | null,
  top: TopRect,
): WristRestLayout {
  if (!keyboardAt || !keyboardSize) {
    return { blocker: "sem_teclado" };
  }
  const [x, y, keyboardZ] = keyboardAt.position;
  const [keyboardWidth, , keyboardDepth] = keyboardSize;
  const z = toNanometer(keyboardZ + keyboardDepth / 2 + WRIST_REST_GAP + WRIST_REST_SIZE.depth / 2);
  if (z + WRIST_REST_SIZE.depth / 2 > top.maxZ + EPSILON) {
    return { blocker: "espaco" };
  }
  const scaleX = toNanometer(
    Math.min(WRIST_REST_SCALE.max, Math.max(WRIST_REST_SCALE.min, keyboardWidth / WRIST_REST_SIZE.width)),
  );
  return { blocker: null, position: [x, y, z], scaleX };
}

/**
 * O corpo do apoio: o modelo do catálogo na cor escolhida (sem ela, a do
 * catálogo), com a escala x da montagem. `null` enquanto a peça não chega do
 * catálogo.
 */
export function wristRestBody(
  keyboard: ItemOf<"teclado">,
  scaleX: number,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
): ItemBody | null {
  const product = productOf(lookup, WRIST_REST_PRODUCT_ID, "wrist_rest");
  if (!product || keyboard.apoio_pulso === undefined) {
    return null;
  }
  const params = withColor(product.params_3d, keyboard.apoio_pulso.cor);
  return resolveBody("wrist_rest", product.modelo_3d_id, { ...params, escala: { x: scaleX } }, manifest);
}

/** O teclado da cena pede o apoio de pulso. */
export function asksWristRest(scene: Scene): boolean {
  return scene.itens.some((item) => item.slot === "teclado" && item.apoio_pulso !== undefined);
}

/** A peça do apoio, quando a cena o pede (para o catálogo carregar). */
export function wristRestProductIds(scene: Scene): string[] {
  return asksWristRest(scene) ? [WRIST_REST_PRODUCT_ID] : [];
}
