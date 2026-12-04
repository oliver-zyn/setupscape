"use client";

import { useMemo, useState } from "react";
import type { ModelManifest } from "@/lib/models/manifest";
import { assembleScene } from "@/lib/scene/assembly";
import { SceneCapture, type SceneSnapshot } from "@/components/share/SceneCapture";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { DEFAULT_CAMERA_VIEW, type CameraViewId } from "./camera";
import { CameraViewToggle } from "./CameraViewToggle";
import { SceneCanvas } from "./SceneCanvas";

export interface ReadOnlySceneProps {
  manifest: ModelManifest | null;
  /**
   * Recebe a captura da cena na vista escolhida (para o card de imagem) e
   * null quando o canvas sai.
   */
  onSnapshotReady?: (snapshot: SceneSnapshot | null) => void;
}

/**
 * A cena do store sem a camada de edição (sem marcadores nem rótulos), só
 * com a troca de vista da câmera. As peças vêm do cache do store; peça que o
 * catálogo não tem não aparece.
 */
export function ReadOnlyScene({ manifest, onSnapshotReady }: ReadOnlySceneProps) {
  const scene = useSceneStore((state) => state.scene);
  const products = useSceneStore((state) => state.products);
  const [view, setView] = useState<CameraViewId>(DEFAULT_CAMERA_VIEW);
  const assembled = useMemo(
    () => assembleScene(scene, (id) => products.get(id), manifest),
    [scene, products, manifest],
  );

  return (
    <>
      <SceneCanvas scene={scene} view={view} manifest={manifest} items={assembled.items}>
        {onSnapshotReady && <SceneCapture view={view} onReady={onSnapshotReady} />}
      </SceneCanvas>
      <CameraViewToggle value={view} onChange={setView} />
    </>
  );
}
