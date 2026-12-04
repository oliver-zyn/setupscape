"use client";

import { Canvas } from "@react-three/fiber";
import { useEffect, type ReactNode } from "react";
import { NeutralToneMapping } from "three";
import type { ModelManifest } from "@/lib/models/manifest";
import { findModel } from "@/lib/models/params";
import type { AssembledItem } from "@/lib/scene/assembly";
import type { Scene } from "@/lib/scene/schema";
import { CAMERA_VIEWS, type CameraViewId } from "./camera";
import { Desk } from "./Desk";
import { FixedCamera } from "./FixedCamera";
import { SceneItems } from "./items/SceneItems";
import { preloadModels } from "./models/gltf";
import { Room } from "./Room";
import { SceneLights } from "./SceneLights";

/** Fundo além das paredes: o mesmo neutro da página. */
const BACKGROUND_COLOR = "#f4f4f2";
/** Limita a densidade de pixels em telas de celular. */
const DPR: [number, number] = [1, 2];
/** Tom neutro: preserva as cores escolhidas na cena. */
const GL_OPTIONS = { toneMapping: NeutralToneMapping };
const CANVAS_STYLE = { position: "absolute", inset: 0 } as const;
/** Mede só no redimensionamento: rolar a página não pede quadro com sombra. */
const RESIZE_OPTIONS = { scroll: false } as const;

export interface SceneCanvasProps {
  scene: Scene;
  /** Vista fixa da câmera; trocar desliza a câmera até a nova. */
  view: CameraViewId;
  /** Manifesto dos GLBs lido no servidor; `null` deixa tudo em caixas. */
  manifest: ModelManifest | null;
  /** Peças escolhidas, montadas por `assembleScene` com o mesmo manifesto. */
  items: readonly AssembledItem[];
  /** Camadas extras dentro do canvas, como os marcadores da edição ou a captura do card. */
  children?: ReactNode;
}

/**
 * A cena 3D somente leitura: quarto, mesa e peças lidos do objeto Scene, com
 * os modelos do manifesto. Os marcadores da edição e a captura do card
 * entram por `children`.
 */
export function SceneCanvas({
  scene,
  view,
  manifest,
  items,
  children,
}: SceneCanvasProps) {
  const roomModel = findModel(manifest, scene.quarto.modelo);
  const deskModel = findModel(manifest, scene.mesa.modelo);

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
      <color attach="background" args={[BACKGROUND_COLOR]} />
      <FixedCamera view={CAMERA_VIEWS[view]} />
      <SceneLights />
      <Room model={roomModel} wallColor={scene.quarto.cor_parede} />
      <Desk model={deskModel} frameColor={scene.mesa.cor} />
      <SceneItems items={items} />
      {children}
    </Canvas>
  );
}
