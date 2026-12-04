"use client";

import { useId, useState } from "react";
import type { Scene } from "@/lib/scene/schema";
import type { SlotGroupId } from "@/lib/scene/slots";
import { SceneErrorBoundary } from "./SceneErrorBoundary";
import { EditableSceneView } from "./SceneView";
import { SlotPanel } from "./SlotPanel";
import styles from "./SceneWorkspace.module.css";

interface SceneWorkspaceProps {
  scene: Scene;
}

/** Cena 3D e painel lateral; o slot escolhido é estado local até a T10. */
export function SceneWorkspace({ scene }: SceneWorkspaceProps) {
  const [selectedGroup, setSelectedGroup] = useState<SlotGroupId | null>(null);
  const panelId = useId();

  return (
    <div className={styles.workspace}>
      <section className={styles.stage} aria-label="Cena 3D do setup">
        <SceneErrorBoundary>
          <EditableSceneView
            scene={scene}
            selectedGroup={selectedGroup}
            panelId={panelId}
            onSlotSelect={setSelectedGroup}
          />
        </SceneErrorBoundary>
      </section>
      <SlotPanel id={panelId} selectedGroup={selectedGroup} />
    </div>
  );
}
