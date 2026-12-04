import {
  KEYBOARD_LAYOUTS,
  KEYBOARD_WIDTH_M,
  type KeyboardLayout,
  keyboardModelId,
} from "./keyboard-layouts";
import type { ModelEntry, ModelManifest } from "./manifest";
import { findModel, type ModelParams } from "./params";

type Scale = NonNullable<ModelParams["escala"]>;

/**
 * Modelo planejado que pode sair de outro já existente: o modelo-base esticado
 * pela razão das medidas nominais. Enquanto o GLB próprio não está no
 * manifesto, o site usa o base; quando o GLB chega, ele passa a valer sozinho.
 */
export interface ModelSubstitute {
  baseId: string;
  /** Escala sobre o modelo-base que dá a medida nominal do modelo pedido. */
  escala: Scale;
}

const KEYBOARD_BASE: KeyboardLayout = "full";

const SUBSTITUTES: ReadonlyMap<string, ModelSubstitute> = new Map(
  KEYBOARD_LAYOUTS.filter((layout) => layout !== KEYBOARD_BASE).map((layout) => [
    keyboardModelId(layout),
    {
      baseId: keyboardModelId(KEYBOARD_BASE),
      escala: { x: KEYBOARD_WIDTH_M[layout] / KEYBOARD_WIDTH_M[KEYBOARD_BASE] },
    },
  ]),
);

export function substituteFor(modelId: string | null | undefined): ModelSubstitute | null {
  return (modelId && SUBSTITUTES.get(modelId)) || null;
}

/** Produto eixo a eixo; eixo sem valor vale 1. Sem nenhum eixo, `undefined`. */
export function multiplyScale(
  a: ModelParams["escala"],
  b: ModelParams["escala"],
): ModelParams["escala"] {
  if (!a) return b;
  if (!b) return a;
  const result: Scale = {};
  for (const axis of ["x", "y", "z"] as const) {
    if (a[axis] !== undefined || b[axis] !== undefined) {
      result[axis] = (a[axis] ?? 1) * (b[axis] ?? 1);
    }
  }
  return result;
}

/**
 * Escala da peça sobre as medidas do modelo-base: a do catálogo vezes a do
 * substituto, se o modelo pedido tiver um. Serve para a caixa genérica, que
 * tem as medidas do modelo-base.
 */
export function scaleOnBase(
  modelId: string | null | undefined,
  escala: ModelParams["escala"],
): ModelParams["escala"] {
  const substitute = substituteFor(modelId);
  return substitute ? multiplyScale(escala, substitute.escala) : escala;
}

/**
 * Modelo a desenhar: o próprio, se estiver no manifesto (com a escala do
 * catálogo); senão o modelo-base do substituto com a escala multiplicada;
 * senão `null` (a peça usa a caixa genérica).
 */
export function resolveModel(
  manifest: ModelManifest | null,
  modelId: string | null | undefined,
  escala: ModelParams["escala"],
): { model: ModelEntry; escala: ModelParams["escala"] } | null {
  const own = findModel(manifest, modelId);
  if (own) return { model: own, escala };
  const substitute = substituteFor(modelId);
  const base = substitute ? findModel(manifest, substitute.baseId) : null;
  return base ? { model: base, escala: scaleOnBase(modelId, escala) } : null;
}
