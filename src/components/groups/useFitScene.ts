"use client";

import { useState } from "react";
import { sameFitScene } from "@/lib/scene/extra-fit";
import type { Scene } from "@/lib/scene/schema";
import type { SceneStore } from "@/store/scene-store";
import { useSceneStore } from "@/store/SceneStoreProvider";

/** A cena para o encaixe dos extras: o mesmo objeto enquanto só a aparência muda. Não serve para desenhar. */
export function useFitScene(): Scene {
  const [select] = useState(() => {
    const fit = sameFitScene();
    return (state: SceneStore) => fit(state.scene);
  });
  return useSceneStore(select);
}
