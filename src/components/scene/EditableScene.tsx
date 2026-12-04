"use client";

import { useMemo, useState } from "react";
import type { ModelManifest } from "@/lib/models/manifest";
import type { Scene } from "@/lib/scene/schema";
import type { SlotGroupId } from "@/lib/scene/slots";
import type { CameraViewId } from "./camera";
import { CameraViewToggle } from "./CameraViewToggle";
import { LabelProjector } from "./LabelProjector";
import {
  buildSlotMarkers,
  isMarkerActive,
  nextHighlight,
  type LabelPoints,
} from "./markers";
import { SceneCanvas } from "./SceneCanvas";
import { SlotLabels } from "./SlotLabels";
import { SlotMarkers } from "./SlotMarkers";

export interface EditableSceneProps {
  scene: Scene;
  view: CameraViewId;
  manifest: ModelManifest | null;
  selectedGroup: SlotGroupId | null;
  /** Id do painel que mostra o grupo escolhido, para o `aria-controls`. */
  panelId: string;
  onViewChange: (view: CameraViewId) => void;
  onSlotSelect: (groupId: SlotGroupId) => void;
}

/**
 * A cena com a camada de edição por cima: discos, hastes e rótulos dos slots,
 * e a troca de vista da câmera.
 */
export function EditableScene({
  scene,
  view,
  manifest,
  selectedGroup,
  panelId,
  onViewChange,
  onSlotSelect,
}: EditableSceneProps) {
  const markers = useMemo(() => buildSlotMarkers(scene), [scene]);
  const [hoveredGroup, setHoveredGroup] = useState<SlotGroupId | null>(null);
  const [focusedGroup, setFocusedGroup] = useState<SlotGroupId | null>(null);
  const [labelPoints, setLabelPoints] = useState<LabelPoints>({});
  const highlight = {
    selected: selectedGroup,
    hovered: hoveredGroup,
    focused: focusedGroup,
  };

  function isActive(groupId: SlotGroupId) {
    return isMarkerActive(groupId, highlight);
  }

  function handleHoverChange(groupId: SlotGroupId, hovered: boolean) {
    setHoveredGroup((current) => nextHighlight(current, groupId, hovered));
  }

  function handleFocusChange(groupId: SlotGroupId, focused: boolean) {
    setFocusedGroup((current) => nextHighlight(current, groupId, focused));
  }

  return (
    <>
      <SceneCanvas scene={scene} view={view} manifest={manifest}>
        <SlotMarkers
          markers={markers}
          isActive={isActive}
          pointerOverSlot={hoveredGroup !== null}
          onHoverChange={handleHoverChange}
          onSelect={onSlotSelect}
        />
        <LabelProjector markers={markers} onProject={setLabelPoints} />
      </SceneCanvas>
      <CameraViewToggle value={view} onChange={onViewChange} />
      <SlotLabels
        markers={markers}
        points={labelPoints}
        panelId={panelId}
        selectedGroup={selectedGroup}
        isActive={isActive}
        onHoverChange={handleHoverChange}
        onFocusChange={handleFocusChange}
        onSelect={onSlotSelect}
      />
    </>
  );
}
