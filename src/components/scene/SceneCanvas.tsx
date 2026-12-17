"use client";

import { Canvas, type RootState } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { NeutralToneMapping, type WebGLRenderer } from "three";
import type { BloomEffect, EffectComposer as EffectComposerImpl } from "postprocessing";
import type { ModelManifest } from "@/lib/models/manifest";
import { findModel } from "@/lib/models/params";
import type { AssembledItem } from "@/lib/scene/assembly";
import { DESK_ANCHORS } from "@/lib/scene/anchors";
import type { SolidBox } from "@/lib/scene/desk-solids";
import { DESK_LAYOUTS, drawersOnRight, resolveDeskModel, type DeskModelId } from "@/lib/scene/desks";
import { ledStripColor, type GlowDecal, type LedStripAssembly } from "@/lib/scene/led-strips";
import { lightBarColor, type LightBarGlow } from "@/lib/scene/light-bar";
import type { LightingMode, LightingPreset } from "@/lib/scene/lighting";
import { pcRgbColor } from "@/lib/scene/pc-rgb";
import type { QualitySettings } from "@/lib/scene/quality";
import type { RoomDecorAssembly } from "@/lib/scene/room-decor";
import type { Scene } from "@/lib/scene/schema";
import type { SlotId } from "@/lib/scene/slots";
import { showsStars, starColor } from "@/lib/scene/stars";
import { hexPanelColor, type WallShelfAssembly } from "@/lib/scene/wall-shelf";
import type { StageFrame } from "@/lib/ui/stage-insets";
import { cameraViewFor, type CameraViewId } from "./camera";
import { ContactShadowLayer } from "./ContactShadowLayer";
import { Desk } from "./Desk";
import { CameraMemory, FreeCamera } from "./FreeCamera";
import { viewLimits } from "./free-camera";
import {
  interiorCameraView,
  interiorLimits,
  interiorObstacles,
  interiorSubjectOf,
  type InteriorSubject,
} from "./interior-camera";
import { interiorFillAim } from "./interior-light";
import { InteriorDisplayContext, type InteriorDisplay } from "./items/InteriorView";
import { SceneItems } from "./items/SceneItems";
import { preloadModels } from "./models/gltf";
import { WallpaperResolutionContext } from "./models/useScreenWallpaper";
import { ReadyProbe } from "./ReadyProbe";
import { Room } from "./Room";
import { applyBloom, applyOcclusion, SceneComposerContext, SceneEffects, type OcclusionPass } from "./SceneEffects";
import { SceneFixedPieces } from "./SceneFixedPieces";
import { SceneLedStrips } from "./SceneLedStrips";
import { SceneLighting, type LightBarLight } from "./SceneLighting";
import { SceneStars } from "./SceneStars";
import { StageVignette } from "./StageVignette";
import styles from "./SceneCanvas.module.css";

/**
 * Tom neutro: preserva as cores escolhidas na cena. Com o pós-processamento,
 * o mesmo tom vai no fim dele, e o antisserrilhado é o MSAA do compositor (o
 * do canvas não vale ali e dobraria o custo).
 */
const GL_WITH_COMPOSER = { toneMapping: NeutralToneMapping, antialias: false };
const GL_DIRECT = { toneMapping: NeutralToneMapping, antialias: true };
const CANVAS_STYLE = { position: "absolute", inset: 0 } as const;
/** Mede só no redimensionamento: rolar a página não pede quadro com sombra. */
const RESIZE_OPTIONS = { scroll: false } as const;

/** O nome do palco para o leitor de tela, com os atalhos dele; no "Ver por dentro", o giro é em volta do PC. */
const CANVAS_LABEL = "Cena 3D: V troca a vista, L troca a luz, as setas giram a câmera, + e - aproximam";
const INTERIOR_CANVAS_LABEL = "Cena 3D, por dentro do PC: as setas giram em volta dele, + e - aproximam, V volta à vista";
const CANVAS_SHORTCUTS = "ArrowLeft ArrowRight ArrowUp ArrowDown + - V L";

/** Onde a pessoa mexeu na câmera: na vista de fora ou no "Ver por dentro". */
export type CameraMoveSpot = "fora" | "dentro";

export interface SceneCanvasProps {
  scene: Scene;
  /** Vista de partida da câmera; trocar desliza a câmera até a nova. */
  view: CameraViewId;
  /**
   * Muda a cada vista pedida (o botão, `V`), mesmo a de agora: a câmera
   * desliza de volta para ela, desfazendo o giro e o zoom da pessoa.
   */
  viewRequest?: number;
  /** A pessoa mexeu na câmera: uma vez depois de cada vista pedida (e de entrar no "Por dentro"). */
  onCameraMove?: (spot: CameraMoveSpot) => void;
  /** Interface por cima do palco (editor): a vista se centra no espaço livre. */
  frame?: StageFrame;
  /** Luz de dia ou de noite; trocar mistura uma na outra. */
  lighting: LightingMode;
  /** O que o nível de qualidade liga (`QUALITY_SETTINGS`). */
  quality: QualitySettings;
  /** O navegador não desenha o pós-processamento: a cena deve cair para o baixo. */
  onEffectsUnsupported: () => void;
  /** Manifesto dos GLBs lido no servidor; `null` deixa tudo em caixas. */
  manifest: ModelManifest | null;
  /** Peças escolhidas, montadas por `assembleScene` com o mesmo manifesto. */
  items: readonly AssembledItem[];
  /** Fitas de LED da mesma montagem (`ledStrips`) e os decalques delas. */
  ledStrips: LedStripAssembly;
  /** Prateleira e painel hexagonal da mesma montagem (`wallShelf`) e o halo do painel. */
  wallShelf: WallShelfAssembly;
  /** Tapete felpudo, banquinho e painel ripado da mesma montagem (`roomDecor`). */
  roomDecor: RoomDecorAssembly;
  /** A montagem desenhou um projetor de estrelas (`starProjector`): à noite, na Alta, as estrelas acendem. */
  starProjector: boolean;
  /** A luz da barra do monitor da mesma montagem (`lightBar`): o spot e a poça no tampo; `null` sem barra. */
  lightBar: LightBarGlow | null;
  /** Editor: clicar numa peça a escolhe. Sem ele (link público), as peças não reagem ao ponteiro. */
  onItemSelect?: (item: AssembledItem) => void;
  /** Editor: o slot da peça sob o ponteiro, ou `null` (os marcadores aparecem nela). */
  onItemHover?: (slot: SlotId | null) => void;
  /**
   * "Ver por dentro" (editor): a câmera vai para o lado do vidro do PC e gira
   * pouco em volta dele, e o gabinete fica sem a lateral. Sem PC, nada muda.
   */
  interiorOpen?: boolean;
  /**
   * Chamado uma vez, logo depois do primeiro quadro com a cena inteira (nada
   * baixando): até lá, o palco mostra o carregamento.
   */
  onReady?: () => void;
  /** Camadas extras dentro do canvas, como os marcadores da edição ou a captura do card. */
  children?: ReactNode;
}

/**
 * A cena 3D somente leitura: quarto, mesa e peças lidos do objeto Scene, com
 * os modelos do manifesto, a luz de dia ou de noite (com a luz colorida do
 * quarto, as fitas de LED, o painel hexagonal, a barra de luz do monitor e
 * a cor do RGB do PC, quando a cena tem) e os
 * efeitos do nível de qualidade (sombras,
 * oclusão ambiente, bloom, decalques de brilho). Os marcadores da edição e a
 * captura do card entram por `children`. Ligar ou desligar o compositor
 * refaz o canvas: o antisserrilhado do contexto WebGL só se escolhe ao criar.
 * Por cima do canvas (e por baixo do que vem depois, como os marcadores), a
 * vinheta do palco: CSS, fora da captura do card.
 */
export function SceneCanvas({
  scene,
  view,
  viewRequest = 0,
  onCameraMove,
  frame,
  lighting,
  quality,
  onEffectsUnsupported,
  manifest,
  items,
  ledStrips,
  wallShelf,
  roomDecor,
  starProjector,
  lightBar,
  onItemSelect,
  onItemHover,
  interiorOpen = false,
  onReady,
  children,
}: SceneCanvasProps) {
  const roomModel = findModel(manifest, scene.quarto.modelo);
  // Mesa que o site não conhece: a `desk_120`, a mesma da montagem das peças.
  const deskId = resolveDeskModel(scene.mesa.modelo);
  const deskLayout = DESK_LAYOUTS[deskId];
  const deskModel = findModel(manifest, deskId);
  const deskTop = DESK_ANCHORS[deskId].top;
  const composerRef = useRef<EffectComposerImpl>(null);
  const bloomRef = useRef<BloomEffect>(null);
  const occlusionRef = useRef<OcclusionPass>(null);
  const withComposer = quality.composer !== null;
  const stripLight = useGlowLight(ledStripColor(scene), ledStrips.items.length > 0, ledStrips.glow);
  const hexLight = useGlowLight(hexPanelColor(scene), wallShelf.panel !== null, wallShelf.glow);
  const rgbColor = pcRgbColor(scene);
  const barLight = useLightBarLight(lightBarColor(scene), lightBar);
  const followLighting = useCallback((preset: LightingPreset) => {
    applyBloom(bloomRef.current, preset.bloom);
    applyOcclusion(occlusionRef.current, preset.occlusion);
  }, []);

  useEffect(() => {
    preloadModels([roomModel, deskModel]);
  }, [roomModel, deskModel]);

  const mirroredDesk = drawersOnRight(deskId, scene.mesa.gaveteiro);
  const interiorCamera = useInteriorCamera(
    interiorOpen ? items.find((item) => item.slot === "pc") : undefined,
    items,
    deskId,
    mirroredDesk,
  );
  const outsideView = cameraViewFor(view, deskId, scene.prateleira !== undefined);
  // A órbita da pessoa sobrevive ao canvas refeito (a qualidade liga ou desliga os efeitos).
  const [cameraMemory] = useState(() => new CameraMemory());
  const onMoveRef = useRef(onCameraMove);
  useEffect(() => {
    onMoveRef.current = onCameraMove;
  });
  const inside = interiorCamera !== null;
  const handleCameraMove = useCallback(() => onMoveRef.current?.(inside ? "dentro" : "fora"), [inside]);
  const interiorDisplay = useMemo<InteriorDisplay>(
    () => ({ detail: quality.interiorDetail, open: interiorCamera !== null }),
    [quality.interiorDetail, interiorCamera],
  );

  return (
    <>
      <Canvas
        key={withComposer ? "compositor" : "direto"}
        frameloop="demand"
        shadows={quality.shadowMapSize > 0 ? "percentage" : false}
        dpr={quality.dpr}
        gl={withComposer ? GL_WITH_COMPOSER : GL_DIRECT}
        resize={RESIZE_OPTIONS}
        style={CANVAS_STYLE}
        tabIndex={0}
        role="img"
        aria-label={interiorCamera ? INTERIOR_CANVAS_LABEL : CANVAS_LABEL}
        aria-keyshortcuts={CANVAS_SHORTCUTS}
        className={styles.canvas}
        onCreated={
          withComposer
            ? (state: RootState) => {
                if (!supportsComposer(state.gl)) onEffectsUnsupported();
              }
            : undefined
        }
      >
        <FreeCamera
          view={interiorCamera?.view ?? outsideView}
          viewKey={interiorCamera ? `dentro:${interiorCamera.key}` : `${view}:${viewRequest}`}
          interior={inside}
          limits={interiorCamera?.limits ?? viewLimits(outsideView)}
          frame={frame}
          memory={cameraMemory}
          onMove={handleCameraMove}
        />
        <SceneLighting
          mode={lighting}
          roomLight={scene.ambiente}
          shadowMapSize={quality.shadowMapSize}
          glowDecals={quality.glowDecals}
          ledStrips={stripLight}
          pcRgb={rgbColor === null ? undefined : { color: rgbColor, glow: withComposer }}
          hexPanel={hexLight}
          lightBar={barLight}
          interiorFill={interiorCamera?.fill}
          onApply={followLighting}
        />
        {(quality.contactShadows || quality.shadowMapSize > 0) && (
          <ContactShadowLayer
            contactShadows={quality.contactShadows}
            shadowMapSize={quality.shadowMapSize}
            deskTop={deskTop}
          />
        )}
        <Room model={roomModel} wallColor={scene.quarto.cor_parede} />
        <Desk
          layout={deskLayout}
          model={deskModel}
          frameColor={scene.mesa.cor}
          mirrored={mirroredDesk}
        />
        <WallpaperResolutionContext value={quality.wallpaperResolution}>
          <InteriorDisplayContext value={interiorDisplay}>
            <SceneItems items={items} onSelect={onItemSelect} onHoverSlot={onItemHover} />
          </InteriorDisplayContext>
        </WallpaperResolutionContext>
        <SceneLedStrips strips={ledStrips.items} />
        <SceneFixedPieces
          pieces={[wallShelf.shelf, wallShelf.panel, roomDecor.rug, roomDecor.stool, roomDecor.slatPanel]}
        />
        {showsStars(quality, lighting, starProjector) && <SceneStars color={starColor(scene.ambiente?.cor)} />}
        <SceneEffects
          settings={quality.composer}
          composerRef={composerRef}
          bloomRef={bloomRef}
          occlusionRef={occlusionRef}
        />
        <SceneComposerContext value={composerRef}>{children}</SceneComposerContext>
        {onReady && <ReadyProbe onReady={onReady} />}
      </Canvas>
      <StageVignette testId="vinheta-do-palco" />
    </>
  );
}

/**
 * A câmera do "Ver por dentro" para o PC montado: a vista de entrada, os
 * limites do giro e o preenchimento de luz do interior. Só muda de
 * identidade quando o gabinete muda de lugar ou de tamanho (outra edição da
 * cena não reinicia a câmera); `null` sem PC.
 */
function useInteriorCamera(
  pc: AssembledItem | undefined,
  items: readonly AssembledItem[],
  desk: DeskModelId,
  mirroredDesk: boolean,
) {
  const key = pc ? JSON.stringify(interiorSubjectOf(pc)) : null;
  // As peças em volta mudam a entrada e os limites, mas não são outra vista: a câmera não recomeça.
  const obstaclesKey = pc ? JSON.stringify(interiorObstacles(pc, items, desk, mirroredDesk)) : null;
  return useMemo(() => {
    if (key === null || obstaclesKey === null) return null;
    const subject = JSON.parse(key) as InteriorSubject;
    const obstacles = JSON.parse(obstaclesKey) as SolidBox[];
    const view = interiorCameraView(subject, obstacles);
    return { key, view, limits: interiorLimits(subject, view, obstacles), fill: interiorFillAim(subject) };
  }, [key, obstaclesKey]);
}

/**
 * A cor e os decalques das fitas (ou do painel hexagonal) para a luz da
 * cena; `undefined` sem nada desenhado (`drawn`). Os decalques só mudam de
 * identidade quando mudam de lugar ou de tamanho: outra edição da cena (a
 * cor da parede) não refaz os planos.
 */
function useGlowLight(
  color: string | null,
  drawn: boolean,
  glow: readonly GlowDecal[],
): { color: string; decals: readonly GlowDecal[] } | undefined {
  const glowKey = JSON.stringify(glow);
  const decals = useMemo(() => JSON.parse(glowKey) as GlowDecal[], [glowKey]);
  return useMemo(
    () => (color !== null && drawn ? { color, decals } : undefined),
    [color, drawn, decals],
  );
}

/**
 * A cor e a luz da barra do monitor para a luz da cena; `undefined` sem
 * barra desenhada. A luz só muda de identidade quando muda de lugar (outro
 * monitor, outra mesa) ou de cor: outra edição da cena não refaz a poça.
 */
function useLightBarLight(color: string | null, glow: LightBarGlow | null): LightBarLight | undefined {
  const glowKey = glow === null ? null : JSON.stringify(glow);
  const aim = useMemo(() => (glowKey === null ? null : (JSON.parse(glowKey) as LightBarGlow)), [glowKey]);
  return useMemo(() => (color !== null && aim !== null ? { color, ...aim } : undefined), [color, aim]);
}

/**
 * O compositor desenha em alvos de ponto flutuante (meia precisão): sem a
 * extensão que deixa desenhar neles, a tela sairia vazia sem erro nenhum.
 */
function supportsComposer(gl: WebGLRenderer): boolean {
  return (
    gl.extensions.has("EXT_color_buffer_float") ||
    gl.extensions.has("EXT_color_buffer_half_float")
  );
}
