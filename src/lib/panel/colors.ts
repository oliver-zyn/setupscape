import {
  CASE_DEFAULT_COLOR,
  CHAIR_DEFAULT_COLOR,
  DESKMAT_DEFAULT_COLOR,
  extraVariantOf,
  KEYBOARD_DEFAULT_COLOR,
  MONITOR_DEFAULT_COLOR,
  MOUSE_DEFAULT_COLOR,
} from "@/lib/pieces/options";
import { NEW_SCENE_WALL_COLOR, type SceneItem } from "@/lib/scene/schema";

export interface ColorSwatch {
  label: string;
  hex: string;
}

/**
 * As cores de material (peças, mesa, parede, interior do PC), da paleta de
 * docs/MODELOS_3D.md: uma paleta só. Cada lugar mostra primeiro as suas
 * (`ColorPalette.shown`) e o "+" abre o resto, com a cor livre.
 */
export const MATERIAL_COLORS: readonly ColorSwatch[] = [
  { label: "Preto", hex: "#1e1f24" },
  { label: "Branco", hex: "#f1f1f1" },
  { label: "Cinza", hex: "#8a8d93" },
  { label: "Prata", hex: "#c4c7cc" },
  { label: "Grafite", hex: "#2b2d36" },
  { label: "Vermelho", hex: "#c0392b" },
  { label: "Azul", hex: "#2f5fd0" },
  { label: "Verde", hex: "#3a8f5a" },
  { label: "Rosa", hex: "#ec8fb0" },
  { label: "Roxo", hex: "#7e57c2" },
  { label: "Marrom", hex: "#7b5a43" },
  { label: "Madeira", hex: "#c9a47c" },
  { label: "Nogueira", hex: "#a47551" },
  { label: "Ardósia", hex: NEW_SCENE_WALL_COLOR },
  { label: "Azul-noite", hex: "#2b2d42" },
  { label: "Areia", hex: "#d6d1c7" },
  { label: "Terracota", hex: "#e8735c" },
  { label: "Sálvia", hex: "#4f9a66" },
];

/** Roxo da luz do quarto: o primeiro da paleta e a cor livre de quem ainda não escolheu. */
export const DEFAULT_ROOM_LIGHT_COLOR = "#9050ff";

/**
 * Azul padrão do RGB do gabinete (`emissive_rgb` de docs/MODELOS_3D.md): o que acende
 * sem cor escolhida e a cor livre de quem ainda não escolheu.
 */
export const DEFAULT_PC_RGB_COLOR = "#3d5afe";

/**
 * As cores de luz (luz do quarto, LEDs, barra de luz): a outra paleta,
 * saturadas como as fitas e os painéis de luz, e o branco quente. Cores da
 * cena, não da interface.
 */
export const LIGHT_COLORS: readonly ColorSwatch[] = [
  { label: "Roxo", hex: DEFAULT_ROOM_LIGHT_COLOR },
  { label: "Azul", hex: "#3d6bff" },
  { label: "Ciano", hex: "#2cc8e8" },
  { label: "Rosa", hex: "#ff4fa8" },
  { label: "Verde", hex: "#33d17a" },
  { label: "Âmbar", hex: "#ffaa33" },
  { label: "Vermelho", hex: "#ff3d3d" },
  { label: "Magenta", hex: "#ff2bd6" },
  { label: "Branco quente", hex: "#ffdcb0" },
];

/** Uma paleta num lugar: as cores todas e as que ficam à mostra antes do "+". */
export interface ColorPalette {
  colors: readonly ColorSwatch[];
  shown: readonly string[];
}

function paletteOf(colors: readonly ColorSwatch[], shown: readonly string[]): ColorPalette {
  for (const hex of shown) {
    if (!colors.some((swatch) => swatch.hex === hex)) {
      throw new Error(`${hex} não está na paleta`);
    }
  }
  return { colors, shown };
}

/** Peças, extras e decoração. */
export const ITEM_PALETTE = paletteOf(MATERIAL_COLORS, [
  "#1e1f24",
  "#f1f1f1",
  "#8a8d93",
  "#c4c7cc",
  "#c0392b",
  "#2f5fd0",
]);

/** Peças de dentro do PC: o preto, o branco e o cinza. */
export const INTERIOR_PALETTE = paletteOf(MATERIAL_COLORS, ["#1e1f24", "#f1f1f1", "#8a8d93"]);

export const DESK_PALETTE = paletteOf(MATERIAL_COLORS, ["#f1f1f1", "#1e1f24", "#c9a47c", "#8a8d93"]);

export const WALL_PALETTE = paletteOf(MATERIAL_COLORS, [
  NEW_SCENE_WALL_COLOR,
  "#2b2d42",
  "#f1f1f1",
  "#d6d1c7",
  "#e8735c",
]);

export const LIGHT_PALETTE = paletteOf(LIGHT_COLORS, [
  DEFAULT_ROOM_LIGHT_COLOR,
  "#3d6bff",
  "#2cc8e8",
  "#ff4fa8",
  "#33d17a",
  "#ffaa33",
]);

/** O nome de uma cor da paleta; fora dela, `null`. */
export function colorName(palette: ColorPalette, hex: string): string | null {
  const normalized = normalizeHexColor(hex);
  return palette.colors.find((swatch) => swatch.hex === normalized)?.label ?? null;
}

/** Cor do campo de cor quando o valor não é uma cor `#rrggbb`. */
const FALLBACK_COLOR = "#8a8d93";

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

/** Cor sem escolha de quem usa: a padrão da peça (no extra, a da variante), como a cena desenha. */
export function defaultItemColor(item: SceneItem): string {
  switch (item.slot) {
    case "pc":
      return CASE_DEFAULT_COLOR;
    case "monitor":
      return MONITOR_DEFAULT_COLOR;
    case "teclado":
      return KEYBOARD_DEFAULT_COLOR;
    case "mouse":
      return MOUSE_DEFAULT_COLOR;
    case "tapete":
      return DESKMAT_DEFAULT_COLOR;
    case "cadeira":
      return CHAIR_DEFAULT_COLOR;
    case "extra":
      return extraVariantOf(item.tipo, item.variante).cor;
  }
}

/** Valor do `<input type="color">`, que sempre precisa de uma cor `#rrggbb`. */
export function colorInputValue(cor: string | null, original: string): string {
  return normalizeHexColor(cor ?? "") ?? normalizeHexColor(original) ?? FALLBACK_COLOR;
}
