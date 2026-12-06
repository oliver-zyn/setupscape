"use client";

import { useState } from "react";
import { sameFitScene } from "@/lib/scene/extra-fit";
import type { Scene } from "@/lib/scene/schema";
import type { SceneStore } from "@/store/scene-store";
import { useSceneStore } from "@/store/SceneStoreProvider";

/**
 * A cena do store para o encaixe dos extras: o mesmo objeto enquanto só a
 * aparência muda (cores, luz do quarto, RGB, papel de parede), então o
 * componente não renderiza de novo e os `useMemo` que dependem dela não
 * refazem as montagens. Não serve para desenhar (as cores podem estar velhas).
 */
export function useFitScene(): Scene {
  const [select] = useState(() => {
    const fit = sameFitScene();
    return (state: SceneStore) => fit(state.scene);
  });
  return useSceneStore(select);
}
