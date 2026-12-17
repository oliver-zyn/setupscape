"use client";

import { monitorsFit } from "@/lib/scene/assembly";
import { monitorItems } from "@/lib/scene/monitors";
import type { Scene } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { useModelManifest } from "./manifest-context";

/** Os monitores da cena cabem na mesa dela, como a cena os desenha (com as medidas do manifesto). */
export function useMonitorFit(): (scene: Scene) => boolean {
  const manifest = useModelManifest();
  return (scene) => monitorsFit(scene, manifest);
}

/**
 * O segundo monitor da cena não cabe ao lado do principal na mesa dela e
 * não aparece (mesa trocada, monitor maior no outro lado).
 */
export function useSecondMonitorHidden(): boolean {
  const scene = useSceneStore((state) => state.scene);
  const fits = useMonitorFit();
  return monitorItems(scene).length > 1 && !fits(scene);
}
