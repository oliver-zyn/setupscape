"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import type { AssembledItem } from "@/lib/scene/assembly";
import type { DeskModelId } from "@/lib/scene/desks";
import { framingSubject } from "@/lib/scene/framing-subject";
import type { CameraView } from "./camera";
import type { FrameInsets } from "./framing";
import { useSceneComposer } from "./SceneEffects";
import { drawSnapshot } from "./snapshot";

/**
 * Desenha a cena num canvas novo de `width × height` px, enquadrada nas peças principais e fora das faixas `insets`
 * (as de fusão do card). Lança se não houver como desenhar.
 */
export type SceneSnapshot = (width: number, height: number, insets?: FrameInsets) => HTMLCanvasElement;

interface SceneCaptureProps {
  /** A vista da mesa da cena (`cameraViewFor`), a mesma da tela: dá a direção da câmera. */
  view: CameraView;
  items: readonly AssembledItem[];
  desk: DeskModelId;
  /** Recebe a função de captura quando o canvas existe e null quando ele sai. */
  onReady: (snapshot: SceneSnapshot | null) => void;
}

/** Fica dentro do canvas só para oferecer a captura, que usa a luz de agora e o compositor, se houver. */
export function SceneCapture({ view, items, desk, onReady }: SceneCaptureProps) {
  const get = useThree((state) => state.get);
  const composerRef = useSceneComposer();
  const subject = useMemo(() => framingSubject(items, desk), [items, desk]);

  useEffect(() => {
    onReady((width, height, insets) =>
      drawSnapshot(
        { ...get(), composer: composerRef?.current ?? null },
        view,
        width,
        height,
        copyOf,
        { subject, insets },
      ),
    );
    return () => onReady(null);
  }, [get, view, subject, onReady, composerRef]);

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
