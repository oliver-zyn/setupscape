"use client";

import { useId, useState } from "react";
import { useSceneProducts } from "@/components/panel/useSceneProducts";
import type { ModelManifest } from "@/lib/models/manifest";
import type { Scene } from "@/lib/scene/schema";
import { SceneStoreProvider, useSceneStore } from "@/store/SceneStoreProvider";
import { DEFAULT_CAMERA_VIEW, type CameraViewId } from "./camera";
import { SceneErrorBoundary } from "./SceneErrorBoundary";
import { EditableSceneView } from "./SceneView";
import { SlotPanel } from "./SlotPanel";
import styles from "./SceneWorkspace.module.css";

interface SceneWorkspaceProps {
  /** Cena inicial: depois da montagem, a cena vive no store. */
  scene: Scene;
  /** Manifesto dos modelos lido no servidor; `null` deixa tudo em caixas. */
  manifest: ModelManifest | null;
}

/** Cena 3D e painel lateral, ligados ao store da cena. */
export function SceneWorkspace({ scene, manifest }: SceneWorkspaceProps) {
  return (
    <SceneStoreProvider scene={scene}>
      <Workspace manifest={manifest} />
    </SceneStoreProvider>
  );
}

/**
 * A cena e o grupo escolhido vêm do store; a vista da câmera é estado da
 * tela, fora da cena salva. Na montagem, as peças da cena vão para o cache
 * do store (o painel e a cena 3D leem de lá).
 */
function Workspace({ manifest }: { manifest: ModelManifest | null }) {
  const scene = useSceneStore((state) => state.scene);
  const selectedGroup = useSceneStore((state) => state.selectedGroup);
  const selectGroup = useSceneStore((state) => state.selectGroup);
  const [view, setView] = useState<CameraViewId>(DEFAULT_CAMERA_VIEW);
  const panelId = useId();
  const products = useSceneProducts();

  return (
    <div className={styles.workspace}>
      <section className={styles.stage} aria-label="Cena 3D do setup">
        <SceneErrorBoundary>
          <EditableSceneView
            scene={scene}
            view={view}
            manifest={manifest}
            selectedGroup={selectedGroup}
            panelId={panelId}
            onViewChange={setView}
            onSlotSelect={selectGroup}
          />
        </SceneErrorBoundary>
      </section>
      <SlotPanel id={panelId} selectedGroup={selectedGroup} products={products} />
    </div>
  );
}
