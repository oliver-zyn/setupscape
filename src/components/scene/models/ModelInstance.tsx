"use client";

import { useThree } from "@react-three/fiber";
import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  type ReactNode,
} from "react";
import {
  applyPaintColor,
  applyPartVisibility,
  createModelInstance,
  disposeModelInstance,
} from "@/lib/models/instance";
import type { ModelEntry } from "@/lib/models/manifest";
import {
  acceptsColor,
  modelUrl,
  resolvePartVisibility,
  resolveScale,
  type ModelParams,
} from "@/lib/models/params";
import { useModelGltf } from "./gltf";
import { ModelErrorBoundary } from "./ModelErrorBoundary";

export interface ModelInstanceProps {
  /** Entrada do manifesto (`findModel`); `null` mostra o substituto. */
  model: ModelEntry | null;
  /** Cor do `paint_main`, escala por eixo e partes visíveis. */
  params?: ModelParams;
  /** Aparece sem modelo, enquanto o GLB carrega e se ele falhar. */
  fallback: ReactNode;
  /** Falso para peças que só recebem sombra, como o quarto. */
  castShadow?: boolean;
}

/**
 * Um modelo do manifesto na origem do grupo pai: a origem do GLB (ponto de
 * apoio) fica em (0, 0, 0), sem recentralizar pela caixa. Quem posiciona,
 * gira ou espelha é o grupo em volta. Cada instância tem Suspense e error
 * boundary próprios, para um GLB lento ou quebrado não derrubar a cena.
 */
export function ModelInstance({
  model,
  params,
  fallback,
  castShadow = true,
}: ModelInstanceProps) {
  if (!model) {
    return fallback;
  }
  return (
    <ModelErrorBoundary key={model.id} modelId={model.id} fallback={fallback}>
      <Suspense fallback={fallback}>
        <LoadedModel model={model} params={params} castShadow={castShadow} />
      </Suspense>
    </ModelErrorBoundary>
  );
}

interface LoadedModelProps {
  model: ModelEntry;
  params: ModelParams | undefined;
  castShadow: boolean;
}

function LoadedModel({ model, params, castShadow }: LoadedModelProps) {
  const { scene } = useModelGltf(modelUrl(model));
  const invalidate = useThree((state) => state.invalidate);
  const instance = useMemo(
    () => createModelInstance(scene, { castShadow }),
    [scene, castShadow],
  );
  const color = acceptsColor(model) ? params?.cor : undefined;
  const partes = params?.partes;

  useEffect(() => () => disposeModelInstance(instance), [instance]);

  useLayoutEffect(() => {
    applyPaintColor(instance, color);
    applyPartVisibility(instance.root, resolvePartVisibility(model, partes));
    invalidate();
  }, [instance, model, color, partes, invalidate]);

  return (
    <primitive
      object={instance.root}
      scale={resolveScale(model, params?.escala)}
    />
  );
}
