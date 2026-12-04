"use client";

import { useMemo, useState } from "react";
import type { ModelManifest } from "@/lib/models/manifest";
import { assembleScene } from "@/lib/scene/assembly";
import type { Scene } from "@/lib/scene/schema";
import type { SlotGroupId } from "@/lib/scene/slots";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { useViewStore } from "@/store/view-store";
import type { CameraViewId } from "./camera";
import { CameraViewToggle } from "./CameraViewToggle";
import { LabelProjector } from "./LabelProjector";
import { LightingToggle } from "./LightingToggle";
import { QualityMenu } from "./QualityMenu";
import {
  buildSlotMarkers,
  isMarkerActive,
  nextHighlight,
  type LabelPoints,
} from "./markers";
import { SceneCanvas } from "./SceneCanvas";
import { useSceneQuality } from "./scene-quality";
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
 * e a troca de vista da câmera e de luz (dia ou noite, guardada no
 * navegador). As peças vêm do cache do store (o painel
 * carrega as da cena); peça ainda não carregada não aparece.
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
  const products = useSceneStore((state) => state.products);
  const lighting = useViewStore((state) => state.lighting);
  const setLighting = useViewStore((state) => state.setLighting);
  const setQuality = useViewStore((state) => state.setQuality);
  const markEffectsFailed = useViewStore((state) => state.markEffectsFailed);
  const quality = useSceneQuality();
  const assembled = useMemo(
    () => assembleScene(scene, (id) => products.get(id), manifest),
    [scene, products, manifest],
  );
  const markers = useMemo(() => buildSlotMarkers(assembled), [assembled]);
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
      <SceneCanvas
        scene={scene}
        view={view}
        lighting={lighting}
        quality={quality.settings}
        onEffectsUnsupported={markEffectsFailed}
        manifest={manifest}
        items={assembled.items}
      >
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
      <LightingToggle value={lighting} onChange={setLighting} />
      <QualityMenu
        preference={quality.preference}
        level={quality.level}
        deviceLevel={quality.deviceLevel}
        effectsFailed={quality.effectsFailed}
        onChange={setQuality}
      />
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
