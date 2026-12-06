"use client";

import { useMemo, useState } from "react";
import { useOptionalShareCard } from "@/components/share/ShareCardProvider";
import type { ModelManifest } from "@/lib/models/manifest";
import { assembleScene, type AssembledItem } from "@/lib/scene/assembly";
import { resolveDeskModel } from "@/lib/scene/desks";
import type { Scene } from "@/lib/scene/schema";
import type { SlotGroupId } from "@/lib/scene/slots";
import { FULL_STAGE, type StageFrame } from "@/lib/ui/stage-insets";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { useViewStore } from "@/store/view-store";
import { cameraViewFor, type CameraViewId } from "./camera";
import { LabelProjector } from "./LabelProjector";
import {
  buildSlotMarkers,
  isMarkerActive,
  nextHighlight,
  type MarkerProjections,
} from "./markers";
import { SceneCapture } from "./SceneCapture";
import { SceneCanvas } from "./SceneCanvas";
import { useSceneQuality } from "./scene-quality";
import { SlotLabels } from "./SlotLabels";
import { SlotMarkers } from "./SlotMarkers";
import { HIDDEN_IN_SNAPSHOT } from "./snapshot";

export interface EditableSceneProps {
  scene: Scene;
  view: CameraViewId;
  /** A interface por cima do palco: a câmera e os marcadores ficam no espaço livre. */
  frame?: StageFrame;
  manifest: ModelManifest | null;
  selectedGroup: SlotGroupId | null;
  /** Ids do painel que mostra o grupo escolhido e da coluna do seletor, para o `aria-controls`. */
  panelId: string;
  /** Marcador clicado: o rótulo vai junto, para receber o foco de volta; o disco 3D, não. */
  onSlotSelect: (groupId: SlotGroupId, opener: HTMLElement | null) => void;
  /** Peça clicada na cena. */
  onItemSelect: (item: AssembledItem) => void;
  /** Primeiro quadro com a cena inteira (`SceneCanvas`): o palco tira o carregamento. */
  onReady?: () => void;
  /** Peças da cena ainda chegando do catálogo: a cena só aparece com elas. */
  waiting?: boolean;
}

/**
 * A cena com a camada de edição por cima: discos, hastes e rótulos dos
 * slots, e as peças clicáveis (o ponteiro vira a mãozinha sobre elas). Nada
 * mais sobre o palco (vista, luz e qualidade ficam no painel da
 * cena e no cabeçalho). As peças vêm do cache do store (o painel carrega as
 * da cena); peça ainda não carregada não aparece. Na qualidade Baixa, a
 * câmera recentraliza direto quando um painel abre ou fecha. Com o
 * `ShareCardProvider` em volta, oferece a captura da cena (sem os discos dos
 * encaixes) para o salvar mandar a imagem da prévia do link.
 */
export function EditableScene({
  scene,
  view,
  frame = FULL_STAGE,
  manifest,
  selectedGroup,
  panelId,
  onSlotSelect,
  onItemSelect,
  onReady,
  waiting,
}: EditableSceneProps) {
  const products = useSceneStore((state) => state.products);
  const capture = useOptionalShareCard();
  const lighting = useViewStore((state) => state.lighting);
  const markEffectsFailed = useViewStore((state) => state.markEffectsFailed);
  const quality = useSceneQuality();
  const assembled = useMemo(
    () => assembleScene(scene, (id) => products.get(id), manifest),
    [scene, products, manifest],
  );
  const markers = useMemo(() => buildSlotMarkers(assembled), [assembled]);
  const desk = resolveDeskModel(scene.mesa.modelo);
  const direct = quality.level === "low";
  const cameraFrame = useMemo(
    () => (direct && frame.motion ? { insets: frame.insets, motion: null } : frame),
    [direct, frame],
  );
  const [hoveredGroup, setHoveredGroup] = useState<SlotGroupId | null>(null);
  const [focusedGroup, setFocusedGroup] = useState<SlotGroupId | null>(null);
  const [markerProjections, setMarkerProjections] = useState<MarkerProjections>({});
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
        frame={cameraFrame}
        lighting={lighting}
        quality={quality.settings}
        onEffectsUnsupported={markEffectsFailed}
        manifest={manifest}
        items={assembled.items}
        ledStrips={assembled.ledStrips}
        wallShelf={assembled.wallShelf}
        roomDecor={assembled.roomDecor}
        starProjector={assembled.starProjector}
        lightBar={assembled.lightBar}
        onItemSelect={onItemSelect}
        onReady={onReady}
        waiting={waiting}
      >
        <group userData={HIDDEN_IN_SNAPSHOT}>
          <SlotMarkers
            markers={markers}
            isActive={isActive}
            pointerOverSlot={hoveredGroup !== null}
            onHoverChange={handleHoverChange}
            onSelect={(groupId) => onSlotSelect(groupId, null)}
          />
        </group>
        <LabelProjector markers={markers} onProject={setMarkerProjections} />
        {capture && (
          // A direção da vista da tela, como na página do link: a 3/4 própria da mesa, se houver.
          <SceneCapture
            view={cameraViewFor(view, desk, scene.prateleira !== undefined)}
            items={assembled.items}
            desk={desk}
            onReady={capture.setSnapshot}
          />
        )}
      </SceneCanvas>
      <SlotLabels
        markers={markers}
        projections={markerProjections}
        insets={frame.insets}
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
