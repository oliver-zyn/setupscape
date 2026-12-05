"use client";

import { useEffect, useRef, useState } from "react";
import { catalogErrorMessage } from "@/lib/panel/errors";
import { sceneProductIds } from "@/lib/panel/scene-products";
import { monitorArmProductIds } from "@/lib/scene/monitor-arm";
import { loadProducts } from "@/store/catalog-client";
import { useSceneStore, useSceneStoreApi } from "@/store/SceneStoreProvider";

export interface SceneProductsLoad {
  status: "loading" | "ready" | "error";
  error: string | null;
  retry(): void;
}

/**
 * Carrega, na montagem, as peças da cena inicial (itens e config do PC) para
 * o cache do store: o painel mostra nome e specs e a cena 3D lê os
 * `params_3d`. Peças escolhidas depois já entram no cache pela busca; as do
 * braço do monitor, que nenhuma busca mostra, quando a cena passa a pedi-las.
 */
export function useSceneProducts(): SceneProductsLoad {
  const store = useSceneStoreApi();
  useMonitorArmProducts();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; error: string | null } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const ids = sceneProductIds(store.getState().scene);
    loadProducts(store, ids, { signal: controller.signal }).then(
      () => setResult({ attempt, error: null }),
      (error: unknown) => {
        const message = catalogErrorMessage(error, "carregar as peças do setup");
        if (message !== null) setResult({ attempt, error: message });
      },
    );
    return () => controller.abort();
  }, [store, attempt]);

  const settled = result?.attempt === attempt ? result : null;
  return {
    status: settled === null ? "loading" : settled.error === null ? "ready" : "error",
    error: settled?.error ?? null,
    retry: () => setAttempt((current) => current + 1),
  };
}

/**
 * As peças do braço (`monitorArmProductIds`) quando o suporte muda para
 * braço ou chega o segundo monitor no braço. As da cena inicial já vêm na
 * carga acima. Se falhar, os monitores ficam no pé.
 */
function useMonitorArmProducts(): void {
  const store = useSceneStoreApi();
  const key = useSceneStore((state) => monitorArmProductIds(state.scene).join(","));
  const initialKey = useRef(key);

  useEffect(() => {
    if (key === "" || key === initialKey.current) return;
    const controller = new AbortController();
    loadProducts(store, key.split(","), { signal: controller.signal }).catch(() => undefined);
    return () => controller.abort();
  }, [store, key]);
}
