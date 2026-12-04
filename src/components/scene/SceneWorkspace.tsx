"use client";

import { useId, useState } from "react";
import type { ModelManifest } from "@/lib/models/manifest";
import type { Scene } from "@/lib/scene/schema";
import type { SlotGroupId } from "@/lib/scene/slots";
import { DEFAULT_CAMERA_VIEW, type CameraViewId } from "./camera";
import { SceneErrorBoundary } from "./SceneErrorBoundary";
import { EditableSceneView } from "./SceneView";
import { SlotPanel } from "./SlotPanel";
import styles from "./SceneWorkspace.module.css";

interface SceneWorkspaceProps {
  scene: Scene;
  /** Manifesto dos modelos lido no servidor; `null` deixa tudo em caixas. */
  manifest: ModelManifest | null;
}

/**
 * Cena 3D e painel lateral. O slot escolhido é estado local até a T10; a vista
 * da câmera é estado da tela, fora da cena salva.
 */
export function SceneWorkspace({ scene, manifest }: SceneWorkspaceProps) {
  const [view, setView] = useState<CameraViewId>(DEFAULT_CAMERA_VIEW);
  const [selectedGroup, setSelectedGroup] = useState<SlotGroupId | null>(null);
  const panelId = useId();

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
            onSlotSelect={setSelectedGroup}
          />
        </SceneErrorBoundary>
      </section>
      <SlotPanel id={panelId} selectedGroup={selectedGroup} />
    </div>
  );
}
