"use client";

import { Canvas } from "@react-three/fiber";
import type { ReactNode } from "react";
import { NeutralToneMapping } from "three";
import type { Scene } from "@/lib/scene/schema";
import { CAMERA_VIEWS, type CameraViewId } from "./camera";
import { Desk } from "./Desk";
import { FixedCamera } from "./FixedCamera";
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
  /** Camadas extras dentro do canvas, como os marcadores da edição. */
  children?: ReactNode;
}

/**
 * A cena 3D somente leitura: quarto e mesa lidos do objeto Scene. Sem
 * `children`, serve ao link público e à captura do card.
 */
export function SceneCanvas({ scene, view, children }: SceneCanvasProps) {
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
      <Room wallColor={scene.quarto.cor_parede} />
      <Desk frameColor={scene.mesa.cor} />
      {children}
    </Canvas>
  );
}
