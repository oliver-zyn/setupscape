"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOptionalShareCard } from "@/components/share/ShareCardProvider";
import { groupOfSlot, markerOfGroup, type EditorGroupId } from "@/lib/editor/groups";
import type { ModelManifest } from "@/lib/models/manifest";
import { assembleScene, type AssembledItem } from "@/lib/scene/assembly";
import { resolveDeskModel } from "@/lib/scene/desks";
import type { LightingMode } from "@/lib/scene/lighting";
import type { Scene } from "@/lib/scene/schema";
import type { SlotGroupId, SlotId } from "@/lib/scene/slots";
import { FULL_STAGE, type StageFrame } from "@/lib/ui/stage-insets";
import { useViewStore } from "@/store/view-store";
import { cameraViewFor, type CameraViewId } from "./camera";
import { LabelProjector } from "./LabelProjector";
import {
  buildSlotMarkers,
  isMarkerActive,
  nextHighlight,
  shownMarkers,
  type MarkerProjections,
} from "./markers";
import { SceneCapture } from "./SceneCapture";
import { SceneCanvas, type CameraMoveSpot } from "./SceneCanvas";
import { useSceneQuality } from "./scene-quality";
import { SlotLabels } from "./SlotLabels";
import { SlotMarkers } from "./SlotMarkers";
import { HIDDEN_IN_SNAPSHOT } from "./snapshot";

export interface EditableSceneProps {
  scene: Scene;
  /** A vista de partida da câmera livre (`SceneCanvas`). */
  view: CameraViewId;
  /** Muda a cada vista pedida, mesmo a de agora: a câmera volta para ela. */
  viewRequest?: number;
  /** A pessoa girou ou aproximou a câmera. */
  onCameraMove?: (spot: CameraMoveSpot) => void;
  /** A interface por cima do palco: a câmera e os marcadores ficam no espaço livre. */
  frame?: StageFrame;
  manifest: ModelManifest | null;
  /** Dia ou noite, como a casca mostra (a luz do setup ou a preferência). */
  lighting: LightingMode;
  /** O grupo aberto no cartão: o marcador dele fica aceso. */
  selectedGroup: EditorGroupId | null;
  /** Id do cartão do grupo, para o `aria-controls` dos rótulos. */
  panelId: string;
  /** Marcador clicado: o rótulo vai junto, para receber o foco de volta; o disco 3D, não. */
  onSlotSelect: (groupId: SlotGroupId, opener: HTMLElement | null) => void;
  /** Peça clicada na cena. */
  onItemSelect: (item: AssembledItem) => void;
  /** Primeiro quadro com a cena inteira (`SceneCanvas`): o palco tira o carregamento. */
  onReady?: () => void;
  /**
   * "Ver por dentro": a câmera no interior do PC. Os marcadores somem e as
   * peças não abrem o cartão (a câmera gira em volta do gabinete).
   */
  interiorOpen?: boolean;
  /** Modo de visualização: só a cena, sem marcadores; as peças não abrem nada. */
  viewOnly?: boolean;
}

/**
 * Quanto o marcador da peça fica depois que o ponteiro sai dela, para dar
 * tempo de chegar ao rótulo (que, sob o ponteiro, fica).
 */
const PIECE_HOVER_GRACE_MS = 300;

const NO_MARKERS: ReturnType<typeof buildSlotMarkers> = [];

/**
 * A cena com a camada de edição por cima: discos, hastes e rótulos dos
 * slots, e as peças clicáveis (o ponteiro vira a mãozinha sobre elas). Os
 * marcadores aparecem todos só com a cena vazia; com peças, só o da peça sob
 * o ponteiro (`shownMarkers`), e o caminho de sempre é a doca. Na qualidade
 * Baixa, a câmera recentraliza direto quando o cartão abre ou fecha. Com o
 * `ShareCardProvider` em volta, oferece a captura da cena (sem os discos dos
 * encaixes) para o salvar mandar a imagem da prévia do link.
 */
export function EditableScene({
  scene,
  view,
  viewRequest,
  onCameraMove,
  frame = FULL_STAGE,
  manifest,
  lighting,
  selectedGroup,
  panelId,
  onSlotSelect,
  onItemSelect,
  onReady,
  interiorOpen = false,
  viewOnly = false,
}: EditableSceneProps) {
  const capture = useOptionalShareCard();
  const markEffectsFailed = useViewStore((state) => state.markEffectsFailed);
  const quality = useSceneQuality();
  const assembled = useMemo(() => assembleScene(scene, manifest), [scene, manifest]);
  const allMarkers = useMemo(() => buildSlotMarkers(assembled), [assembled]);
  const desk = resolveDeskModel(scene.mesa.modelo);
  const direct = quality.level === "low";
  const cameraFrame = useMemo(
    () => (direct && frame.motion ? { insets: frame.insets, motion: null } : frame),
    [direct, frame],
  );
  const [hoveredGroup, setHoveredGroup] = useState<SlotGroupId | null>(null);
  const [focusedGroup, setFocusedGroup] = useState<SlotGroupId | null>(null);
  const [pieceGroup, setPieceGroup] = useState<SlotGroupId | null>(null);
  const [markerProjections, setMarkerProjections] = useState<MarkerProjections>({});
  const selectedMarker = markerOfGroup(selectedGroup);
  const highlight = {
    selected: selectedMarker,
    hovered: hoveredGroup,
    focused: focusedGroup,
  };
  const markers = useMemo(
    () =>
      interiorOpen || viewOnly
        ? NO_MARKERS
        : shownMarkers(allMarkers, {
            empty: assembled.items.length === 0,
            piece: pieceGroup,
            hovered: hoveredGroup,
            focused: focusedGroup,
          }),
    [allMarkers, assembled.items.length, interiorOpen, viewOnly, pieceGroup, hoveredGroup, focusedGroup],
  );

  // O marcador da peça aparece com o ponteiro nela e some um pouco depois que ele sai.
  const leaveTimer = useRef<number | undefined>(undefined);
  const handleItemHover = useCallback((slot: SlotId | null) => {
    window.clearTimeout(leaveTimer.current);
    if (slot !== null) {
      setPieceGroup(markerOfGroup(groupOfSlot(slot)));
      return;
    }
    leaveTimer.current = window.setTimeout(() => setPieceGroup(null), PIECE_HOVER_GRACE_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(leaveTimer.current), []);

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
        viewRequest={viewRequest}
        onCameraMove={onCameraMove}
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
        onItemSelect={interiorOpen || viewOnly ? undefined : onItemSelect}
        onItemHover={handleItemHover}
        interiorOpen={interiorOpen}
        onReady={onReady}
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
        selectedGroup={selectedMarker}
        isActive={isActive}
        onHoverChange={handleHoverChange}
        onFocusChange={handleFocusChange}
        onSelect={onSlotSelect}
      />
    </>
  );
}
