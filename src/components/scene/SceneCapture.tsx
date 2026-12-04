"use client";

import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import type { CameraView } from "./camera";
import { useSceneComposer } from "./SceneEffects";
import { drawSnapshot } from "./snapshot";

/**
 * Desenha a cena na vista escolhida num canvas novo de `width × height`
 * pixels, já enquadrada para esse formato (como a câmera faz numa tela com
 * esse formato). Lança se não houver como desenhar.
 */
export type SceneSnapshot = (width: number, height: number) => HTMLCanvasElement;

interface SceneCaptureProps {
  /** A vista da mesa da cena (`cameraViewFor`), a mesma da tela. */
  view: CameraView;
  /** Recebe a função de captura quando o canvas existe e null quando ele sai. */
  onReady: (snapshot: SceneSnapshot | null) => void;
}

/**
 * Fica dentro do canvas 3D só para oferecer a captura (o card de imagem usa).
 * A captura desenha com a luz de agora (dia ou noite) e, se houver, pelo
 * compositor de pós-processamento.
 */
export function SceneCapture({ view, onReady }: SceneCaptureProps) {
  const get = useThree((state) => state.get);
  const composerRef = useSceneComposer();

  useEffect(() => {
    onReady((width, height) =>
      drawSnapshot(
        { ...get(), composer: composerRef?.current ?? null },
        view,
        width,
        height,
        copyOf,
      ),
    );
    return () => onReady(null);
  }, [get, view, onReady, composerRef]);

  return null;
}

function copyOf(source: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement("canvas");
  copy.width = source.width;
  copy.height = source.height;
  const context = copy.getContext("2d");
  if (!context) throw new Error("O navegador não deu um canvas 2D para copiar a cena.");
  context.drawImage(source, 0, 0);
  return copy;
}
