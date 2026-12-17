/*
 * Os modos de luz da cena, só os dados (sem o three.js): a casca do editor, a
 * barra da câmera e o `view-store` importam daqui, para o three não entrar no
 * JavaScript inicial. A luz de cada modo fica em `lighting.ts`, que reexporta
 * tudo isto para o código da cena.
 */

/**
 * Luz da cena: "dia" ou "noite". É preferência de quem olha (fica no
 * navegador), fora do JSON da cena e separada do tema do site.
 */
export type LightingMode = "day" | "night";

export const LIGHTING_MODES = ["day", "night"] as const satisfies readonly LightingMode[];

export const DEFAULT_LIGHTING_MODE: LightingMode = "day";

/** Rótulo do botão de cada estado. */
export const LIGHTING_LABELS: Readonly<Record<LightingMode, string>> = {
  day: "Dia",
  night: "Noite",
};

export function isLightingMode(value: unknown): value is LightingMode {
  return value === "day" || value === "night";
}
