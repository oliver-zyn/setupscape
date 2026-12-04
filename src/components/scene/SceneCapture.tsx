"use client";

import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import type { CameraViewId } from "./camera";
import { drawSnapshot } from "./snapshot";

/**
 * Desenha a cena na vista escolhida num canvas novo de `width × height`
 * pixels, já enquadrada para esse formato (como a câmera faz numa tela com
 * esse formato). Lança se não houver como desenhar.
 */
export type SceneSnapshot = (width: number, height: number) => HTMLCanvasElement;

interface SceneCaptureProps {
  view: CameraViewId;
  /** Recebe a função de captura quando o canvas existe e null quando ele sai. */
  onReady: (snapshot: SceneSnapshot | null) => void;
}

/** Fica dentro do canvas 3D só para oferecer a captura (o card de imagem usa). */
export function SceneCapture({ view, onReady }: SceneCaptureProps) {
  const get = useThree((state) => state.get);

  useEffect(() => {
    onReady((width, height) => drawSnapshot(get(), view, width, height, copyOf));
    return () => onReady(null);
  }, [get, view, onReady]);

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
