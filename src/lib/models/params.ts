import type { Vec3 } from "@/lib/scene/anchors";
import { MODELS_BASE_URL, SCALE_MAX, SCALE_MIN, type ModelAxis } from "./contract";
import type { ModelEntry, ModelManifest } from "./manifest";

/**
 * Parâmetros que o site aplica num modelo: cor do `paint_main`, escala sobre o
 * modelo-base (razão por eixo) e visibilidade das partes `part_*`. Quem decide
 * os valores são as opções de cada peça (`src/lib/pieces/resolve.ts`).
 */
export interface ModelParams {
  cor?: string;
  escala?: { x?: number; y?: number; z?: number };
  partes?: Record<string, boolean>;
}

/** Entrada do manifesto pelo id; `null` sem manifesto ou sem o modelo. */
export function findModel(
  manifest: ModelManifest | null,
  modelId: string | null | undefined,
): ModelEntry | null {
  if (!manifest || !modelId) {
    return null;
  }
  return manifest.models.find((model) => model.id === modelId) ?? null;
}

export function modelUrl(model: ModelEntry): string {
  return `${MODELS_BASE_URL}${model.file}`;
}

/** Se o modelo tem `paint_main` para o site recolorir. */
export function acceptsColor(model: ModelEntry): boolean {
  return model.params.color;
}

/**
 * Escala final por eixo. Só os eixos de `scale_axes` mudam; os outros ficam
 * em 1. Valor não finito vira 1 e o resto fica entre `SCALE_MIN` e
 * `SCALE_MAX` (sem espelhar: quem espelha é o grupo que monta a cena).
 */
export function resolveScale(
  model: ModelEntry,
  escala: ModelParams["escala"],
): Vec3 {
  const allowed = new Set<ModelAxis>(model.params.scale_axes);
  const axisScale = (axis: ModelAxis) =>
    allowed.has(axis) ? clampScale(escala?.[axis]) : 1;
  return [axisScale("x"), axisScale("y"), axisScale("z")];
}

/**
 * Visibilidade de cada parte do manifesto. Partes que o modelo não tem são
 * ignoradas; parte sem valor fica visível.
 */
export function resolvePartVisibility(
  model: ModelEntry,
  partes: ModelParams["partes"],
): Record<string, boolean> {
  return Object.fromEntries(
    model.params.parts.map((part) => [part, isPartVisible(part, partes)]),
  );
}

function isPartVisible(part: string, partes: ModelParams["partes"]): boolean {
  if (!partes || !Object.hasOwn(partes, part)) {
    return true;
  }
  return partes[part] !== false;
}

function clampScale(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return 1;
  }
  return Math.min(SCALE_MAX, Math.max(SCALE_MIN, value));
}
