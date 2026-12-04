"use client";

import type { PublicProduct } from "@/lib/catalog/api";
import { monitorsFit } from "@/lib/scene/assembly";
import { monitorItems } from "@/lib/scene/monitors";
import type { Scene } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { useModelManifest } from "./manifest-context";

export interface MonitorFit {
  /** Os monitores da cena cabem na mesa dela, como a cena os desenha; `extra` é a peça recém-escolhida. */
  fits(scene: Scene, extra?: PublicProduct): boolean;
  /** As peças dos monitores da cena já chegaram: antes disso, não dá para saber se cabem. */
  known(scene: Scene): boolean;
}

/** Confere uma edição dos monitores antes de aplicar, com as peças do cache do store. */
export function useMonitorFit(): MonitorFit {
  const products = useSceneStore((state) => state.products);
  const manifest = useModelManifest();
  return {
    fits: (scene, extra) =>
      monitorsFit(scene, (id) => (id === extra?.id ? extra : products.get(id)), manifest),
    known: (scene) => monitorItems(scene).every((item) => products.has(item.produto_id)),
  };
}

/**
 * O segundo monitor da cena não cabe ao lado do principal na mesa dela e
 * não aparece (mesa trocada, link antigo). Falso enquanto as peças não chegam.
 */
export function useSecondMonitorHidden(): boolean {
  const scene = useSceneStore((state) => state.scene);
  const { fits, known } = useMonitorFit();
  return monitorItems(scene).length > 1 && known(scene) && !fits(scene);
}
