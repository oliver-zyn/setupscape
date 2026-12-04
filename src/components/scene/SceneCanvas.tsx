"use client";

import { Canvas } from "@react-three/fiber";
import { useEffect, useRef, type ReactNode } from "react";
import { NeutralToneMapping } from "three";
import type { EffectComposer as EffectComposerImpl } from "postprocessing";
import type { ModelManifest } from "@/lib/models/manifest";
import { findModel } from "@/lib/models/params";
import { DESK } from "@/lib/scene/anchors";
import type { AssembledItem } from "@/lib/scene/assembly";
import {
  FULL_LIGHTING_EFFECTS,
  type LightingEffects,
  type LightingMode,
} from "@/lib/scene/lighting";
import type { Scene } from "@/lib/scene/schema";
import { CAMERA_VIEWS, type CameraViewId } from "./camera";
import { ContactShadowLayer } from "./ContactShadowLayer";
import { Desk } from "./Desk";
import { FixedCamera } from "./FixedCamera";
import { SceneItems } from "./items/SceneItems";
import { preloadModels } from "./models/gltf";
import { Room } from "./Room";
import { SceneComposerContext, SceneEffects } from "./SceneEffects";
import { SceneLighting } from "./SceneLighting";

/** Limita a densidade de pixels em telas de celular. */
const DPR: [number, number] = [1, 2];
/** Tom neutro: preserva as cores escolhidas na cena. Com o pós-processamento, o mesmo tom vai no fim dele. */
const GL_OPTIONS = { toneMapping: NeutralToneMapping };
const CANVAS_STYLE = { position: "absolute", inset: 0 } as const;
/** Mede só no redimensionamento: rolar a página não pede quadro com sombra. */
const RESIZE_OPTIONS = { scroll: false } as const;

export interface SceneCanvasProps {
  scene: Scene;
  /** Vista fixa da câmera; trocar desliza a câmera até a nova. */
  view: CameraViewId;
  /** Luz de dia ou de noite; trocar mistura uma na outra. */
  lighting: LightingMode;
  /** Efeitos caros que a qualidade pode desligar; por padrão, todos. */
  effects?: LightingEffects;
  /** Manifesto dos GLBs lido no servidor; `null` deixa tudo em caixas. */
  manifest: ModelManifest | null;
  /** Peças escolhidas, montadas por `assembleScene` com o mesmo manifesto. */
  items: readonly AssembledItem[];
  /** Camadas extras dentro do canvas, como os marcadores da edição ou a captura do card. */
  children?: ReactNode;
}

/**
 * A cena 3D somente leitura: quarto, mesa e peças lidos do objeto Scene, com
 * os modelos do manifesto, a luz de dia ou de noite, sombras e oclusão
 * ambiente. Os marcadores da edição e a captura do card entram por
 * `children`.
 */
export function SceneCanvas({
  scene,
  view,
  lighting,
  effects = FULL_LIGHTING_EFFECTS,
  manifest,
  items,
  children,
}: SceneCanvasProps) {
  const roomModel = findModel(manifest, scene.quarto.modelo);
  const deskModel = findModel(manifest, scene.mesa.modelo);
  const composerRef = useRef<EffectComposerImpl>(null);

  useEffect(() => {
    preloadModels([roomModel, deskModel]);
  }, [roomModel, deskModel]);

  return (
    <Canvas
      frameloop="demand"
      shadows="percentage"
      dpr={DPR}
      gl={GL_OPTIONS}
      resize={RESIZE_OPTIONS}
      style={CANVAS_STYLE}
    >
      <FixedCamera view={CAMERA_VIEWS[view]} />
      <SceneLighting mode={lighting} shadowMap={effects.shadowMap} />
      {effects.contactShadows && (
        <ContactShadowLayer
          deskWidth={deskModel?.dimensions_m.x ?? DESK.width}
          deskDepth={deskModel?.dimensions_m.z ?? DESK.depth}
        />
      )}
      <Room model={roomModel} wallColor={scene.quarto.cor_parede} />
      <Desk model={deskModel} frameColor={scene.mesa.cor} />
      <SceneItems items={items} />
      <SceneEffects
        ambientOcclusion={effects.ambientOcclusion}
        composerRef={composerRef}
      />
      <SceneComposerContext value={composerRef}>{children}</SceneComposerContext>
    </Canvas>
  );
}
