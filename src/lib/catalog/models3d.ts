import type { Params3d } from "./product";

/**
 * Ids dos modelos-base planejados no STYLE_KIT.md ("Contrato com o site" e
 * "Rodada 2: modelos novos") e as medidas nominais usadas para calcular
 * `params_3d.escala`. Enquanto o GLB não existe no manifesto, o site usa a
 * caixa genérica da categoria; os teclados por formato usam o `keyboard_full`
 * estreitado (src/lib/models/substitute.ts).
 */
export const PLANNED_MODEL_IDS = [
  "desk_120",
  "room_basic",
  "pc_case_mid",
  "monitor_27_flat",
  "keyboard_full",
  "keyboard_60",
  "keyboard_65",
  "keyboard_75",
  "keyboard_tkl",
  "mouse_basic",
  "chair_gaming",
  "chair_ergonomic",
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
const MONITOR_BASE_DIAGONAL_IN = 27;
const MONITOR_BASE_ASPECT = { width: 16, height: 9 } as const;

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
