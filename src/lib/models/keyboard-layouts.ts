/**
 * Formatos de teclado de docs/MODELOS_3D.md ("Teclados"): cada um
 * tem o próprio GLB `keyboard_<layout>`. Sem Zod: entra no navegador.
 */
export const KEYBOARD_LAYOUTS = ["60", "65", "75", "tkl", "full"] as const;

export type KeyboardLayout = (typeof KEYBOARD_LAYOUTS)[number];

export type KeyboardModelId = `keyboard_${KeyboardLayout}`;

/** Largura nominal de cada modelo em X, em metros. */
export const KEYBOARD_WIDTH_M: Readonly<Record<KeyboardLayout, number>> = {
  "60": 0.29,
  "65": 0.31,
  "75": 0.32,
  tkl: 0.36,
  full: 0.44,
};

export function keyboardModelId(layout: KeyboardLayout): KeyboardModelId {
  return `keyboard_${layout}`;
}

/**
 * Formato do teclado, do menor para o maior. O `layout` escolhe o modelo 3D;
 * o 96% tem rótulo próprio e usa o modelo completo estreitado, porque tem
 * teclado numérico. É o que o catálogo infere de cada peça e o que a pessoa
 * escolhe no painel (campo `formato` do teclado na cena).
 */
export const KEYBOARD_FORMATS = ["60", "65", "75", "tkl", "96", "full"] as const;

export type KeyboardFormat = (typeof KEYBOARD_FORMATS)[number];

/** Rótulo de cada formato, o da lista de peças e o do painel. */
export const KEYBOARD_FORMAT_LABELS: Readonly<Record<KeyboardFormat, string>> = {
  "60": "60%",
  "65": "65%",
  "75": "75%",
  tkl: "TKL",
  "96": "96%",
  full: "Completo",
};

const FORMAT_LAYOUT: Readonly<Record<KeyboardFormat, KeyboardLayout>> = {
  "60": "60",
  "65": "65",
  "75": "75",
  tkl: "tkl",
  "96": "full",
  full: "full",
};

export interface KeyboardScale {
  x: number;
}

/**
 * Escala sobre o modelo do formato. Só o 96% tem: usa o `keyboard_full`
 * estreitado (~0,39 m sobre os 0,44 m). Os outros formatos têm modelo próprio
 * na largura certa e ficam sem escala, para não estreitar duas vezes.
 */
const FORMAT_SCALE: Readonly<Partial<Record<KeyboardFormat, KeyboardScale>>> = {
  "96": { x: 0.88 },
};

export function layoutOf(format: KeyboardFormat): KeyboardLayout {
  return FORMAT_LAYOUT[format];
}

/** Modelo e escala (só no 96%) que desenham o formato. */
export function keyboardFormatModel(format: KeyboardFormat): {
  modelId: KeyboardModelId;
  escala?: KeyboardScale;
} {
  const modelId = keyboardModelId(layoutOf(format));
  const escala = FORMAT_SCALE[format];
  return escala ? { modelId, escala: { ...escala } } : { modelId };
}
