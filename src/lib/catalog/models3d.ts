import type { Params3d } from "./product";

/**
 * Ids dos modelos-base planejados no STYLE_KIT.md ("Contrato com o site") e
 * as medidas nominais usadas para calcular `params_3d.escala`. Enquanto o GLB
 * não existe no manifesto, o site usa a caixa genérica da categoria.
 */
export const PLANNED_MODEL_IDS = [
  "desk_120",
  "room_basic",
  "pc_case_mid",
  "monitor_27_flat",
  "keyboard_full",
  "mouse_basic",
  "chair_gaming",
  "gpu_2fan",
  "gpu_3fan",
  "headset_basic",
  "lamp_desk",
  "plant_small",
  "poster_frame",
] as const;

/** Comprimento de `gpu_2fan` e `gpu_3fan` em X. */
export const GPU_BASE_LENGTH_MM = 300;

/** Tela de `monitor_27_flat`: 27" em 16:9. */
export const MONITOR_BASE_DIAGONAL_IN = 27;
const MONITOR_BASE_ASPECT = { width: 16, height: 9 } as const;

export const KEYBOARD_FORMATS = ["full", "96", "tkl", "75", "65", "60"] as const;
export type KeyboardFormat = (typeof KEYBOARD_FORMATS)[number];

/** Rótulo exibido e largura aproximada sobre o teclado completo (~0,44 m). */
export const KEYBOARD_FORMAT_INFO: Readonly<
  Record<KeyboardFormat, { label: string; widthRatio: number }>
> = {
  full: { label: "Completo", widthRatio: 1 },
  "96": { label: "96%", widthRatio: 0.88 },
  tkl: { label: "TKL", widthRatio: 0.82 },
  "75": { label: "75%", widthRatio: 0.73 },
  "65": { label: "65%", widthRatio: 0.71 },
  "60": { label: "60%", widthRatio: 0.66 },
};

/** Razão arredondada em 2 casas, o bastante para a escala de um modelo. */
export function ratio(value: number, base: number): number {
  return Math.round((value / base) * 100) / 100;
}

type Scale = NonNullable<Params3d["escala"]>;

/** Escala só com os eixos diferentes de 1; sem nenhum, `undefined`. */
export function scaleOrUndefined(axes: Scale): Scale | undefined {
  const changed = Object.entries(axes).filter(([, value]) => value !== undefined && value !== 1);
  return changed.length > 0 ? Object.fromEntries(changed) : undefined;
}

/** Três ou mais ventoinhas usam `gpu_3fan`; o resto, `gpu_2fan`. */
export function gpuModelId(fanCount: number | undefined): "gpu_2fan" | "gpu_3fan" {
  return fanCount !== undefined && fanCount >= 3 ? "gpu_3fan" : "gpu_2fan";
}

interface AspectRatio {
  width: number;
  height: number;
}

function screenSize(diagonal: number, aspect: AspectRatio) {
  const hypot = Math.hypot(aspect.width, aspect.height);
  return { width: (diagonal * aspect.width) / hypot, height: (diagonal * aspect.height) / hypot };
}

/**
 * Escala da tela sobre o monitor de 27" 16:9. Em 16:9 dá x = y = polegadas / 27;
 * em ultrawide a largura cresce mais que a altura.
 */
export function monitorScale(
  diagonalIn: number,
  aspect: AspectRatio = MONITOR_BASE_ASPECT,
): { x: number; y: number } {
  const base = screenSize(MONITOR_BASE_DIAGONAL_IN, MONITOR_BASE_ASPECT);
  const screen = screenSize(diagonalIn, aspect);
  return { x: ratio(screen.width, base.width), y: ratio(screen.height, base.height) };
}

/** Valores do campo `size` da base. Map: a chave vem da base ("constructor" não herda nada). */
const KEYBOARD_SIZE_FIELD: ReadonlyMap<string, KeyboardFormat> = new Map<string, KeyboardFormat>([
  ["full size", "full"],
  ["96%", "96"],
  ["tkl (80%)", "tkl"],
  ["75%", "75"],
  ["65%", "65"],
  ["60%", "60"],
]);

const KEYBOARD_NAME_PATTERNS: ReadonlyArray<[RegExp, KeyboardFormat]> = [
  [/\b(tkl|tenkeyless)\b|\b80\s?%/i, "tkl"],
  [/\b(96|98)\s?%|\b1800\b/i, "96"],
  [/\b75\s?%/i, "75"],
  [/\b65\s?%/i, "65"],
  [/\b60\s?%/i, "60"],
];

/** Formato do teclado pelo campo `size` da base ou, sem ele, pelo nome. */
export function keyboardFormat(
  size: string | null | undefined,
  sizeOther: string | null | undefined,
  name: string,
): KeyboardFormat {
  const fromField = KEYBOARD_SIZE_FIELD.get(size?.trim().toLowerCase() ?? "");
  if (fromField) return fromField;
  for (const text of [sizeOther ?? "", name]) {
    for (const [pattern, format] of KEYBOARD_NAME_PATTERNS) {
      if (pattern.test(text)) return format;
    }
  }
  return "full";
}
