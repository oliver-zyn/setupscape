/**
 * Formatos de teclado do STYLE_KIT.md ("Rodada 2: modelos novos"): cada um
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

export function isKeyboardLayout(value: unknown): value is KeyboardLayout {
  return typeof value === "string" && (KEYBOARD_LAYOUTS as readonly string[]).includes(value);
}

export function keyboardModelId(layout: KeyboardLayout): KeyboardModelId {
  return `keyboard_${layout}`;
}
