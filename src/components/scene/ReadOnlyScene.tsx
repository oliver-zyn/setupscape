"use client";

import { useMemo, useState } from "react";
import type { ModelManifest } from "@/lib/models/manifest";
import { assembleScene } from "@/lib/scene/assembly";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { DEFAULT_CAMERA_VIEW, type CameraViewId } from "./camera";
import { CameraViewToggle } from "./CameraViewToggle";
import { SceneCanvas } from "./SceneCanvas";

export interface ReadOnlySceneProps {
  manifest: ModelManifest | null;
}

/**
 * A cena do store sem a camada de edição (sem marcadores nem rótulos), só
 * com a troca de vista da câmera. As peças vêm do cache do store; peça que o
 * catálogo não tem não aparece.
 */
export function ReadOnlyScene({ manifest }: ReadOnlySceneProps) {
  const scene = useSceneStore((state) => state.scene);
  const products = useSceneStore((state) => state.products);
  const [view, setView] = useState<CameraViewId>(DEFAULT_CAMERA_VIEW);
  const assembled = useMemo(
    () => assembleScene(scene, (id) => products.get(id), manifest),
    [scene, products, manifest],
  );

  return (
    <>
      <SceneCanvas scene={scene} view={view} manifest={manifest} items={assembled.items} />
      <CameraViewToggle value={view} onChange={setView} />
    </>
  );
}
