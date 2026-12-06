import { CATEGORIES, type CategoryId } from "@/lib/catalog/categories";
import { NEW_SCENE_WALL_COLOR } from "@/lib/scene/schema";

export interface ColorSwatch {
  label: string;
  hex: string;
}

/** Cores rápidas dos itens, da paleta do STYLE_KIT.md e de `catalog/colors.ts`. */
export const ITEM_SWATCHES: readonly ColorSwatch[] = [
  { label: "Preto", hex: "#1e1f24" },
  { label: "Branco", hex: "#f1f1f1" },
  { label: "Cinza", hex: "#8a8d93" },
  { label: "Prata", hex: "#c4c7cc" },
  { label: "Vermelho", hex: "#c0392b" },
  { label: "Azul", hex: "#2f5fd0" },
  { label: "Verde", hex: "#3a8f5a" },
  { label: "Rosa", hex: "#ec8fb0" },
];

/** A primeira é a da cena nova; o azul-noite segue para as cenas salvas com ele. */
export const WALL_SWATCHES: readonly ColorSwatch[] = [
  { label: "Ardósia", hex: NEW_SCENE_WALL_COLOR },
  { label: "Azul-noite", hex: "#2b2d42" },
  { label: "Branco", hex: "#f1f1f1" },
  { label: "Areia", hex: "#d6d1c7" },
  { label: "Cinza", hex: "#8a8d93" },
  { label: "Verde", hex: "#4f9a66" },
  { label: "Terracota", hex: "#e8735c" },
];

/** Roxo da luz do quarto: o primeiro da paleta e a cor livre de quem ainda não escolheu. */
export const DEFAULT_ROOM_LIGHT_COLOR = "#9050ff";

/**
 * Azul padrão do RGB do gabinete (`emissive_rgb` do STYLE_KIT): o que acende
 * sem cor escolhida e a cor livre de quem ainda não escolheu.
 */
export const DEFAULT_PC_RGB_COLOR = "#3d5afe";

/**
 * Cores prontas da luz do quarto (`ambiente.cor`): saturadas, como as fitas
 * e os painéis de luz, e o branco quente. Cores da cena, não da interface.
 */
export const ROOM_LIGHT_SWATCHES: readonly ColorSwatch[] = [
  { label: "Roxo", hex: DEFAULT_ROOM_LIGHT_COLOR },
  { label: "Azul", hex: "#3d6bff" },
  { label: "Ciano", hex: "#2cc8e8" },
  { label: "Rosa", hex: "#ff4fa8" },
  { label: "Vermelho", hex: "#ff3d3d" },
  { label: "Verde", hex: "#33d17a" },
  { label: "Âmbar", hex: "#ffaa33" },
  { label: "Branco quente", hex: "#ffdcb0" },
];

export const DESK_SWATCHES: readonly ColorSwatch[] = [
  { label: "Branca", hex: "#f1f1f1" },
  { label: "Preta", hex: "#1e1f24" },
  { label: "Madeira", hex: "#c9a47c" },
  { label: "Cinza", hex: "#8a8d93" },
];

/** Cor do campo de cor quando a peça ainda não foi carregada. */
const UNKNOWN_PRODUCT_COLOR = "#8a8d93";

/**
 * Cor em `#rrggbb` minúsculo, como a cena guarda; aceita `#rgb`. Fora do
 * formato, `null`.
 */
export function normalizeHexColor(value: string): string | null {
  const text = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(text)) return text;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(text);
  return short ? `#${short.slice(1).map((digit) => digit + digit).join("")}` : null;
}

/**
 * Cor sem escolha do usuário: a do produto (`params_3d.cor`) ou a da caixa
 * genérica da categoria, como a cena desenha.
 */
export function originalItemColor(
  product: { categoria: CategoryId; params_3d: { cor?: string } } | undefined,
): string {
  if (!product) return UNKNOWN_PRODUCT_COLOR;
  return (
    normalizeHexColor(product.params_3d.cor ?? "") ??
    normalizeHexColor(CATEGORIES[product.categoria].boxColor) ??
    UNKNOWN_PRODUCT_COLOR
  );
}

/** Valor do `<input type="color">`, que sempre precisa de uma cor `#rrggbb`. */
export function colorInputValue(cor: string | null, original: string): string {
  return normalizeHexColor(cor ?? "") ?? normalizeHexColor(original) ?? UNKNOWN_PRODUCT_COLOR;
}
