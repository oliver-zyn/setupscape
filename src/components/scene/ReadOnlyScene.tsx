"use client";

import { useMemo } from "react";
import type { ModelManifest } from "@/lib/models/manifest";
import { assembleScene } from "@/lib/scene/assembly";
import { resolveDeskModel } from "@/lib/scene/desks";
import type { StageFrame } from "@/lib/ui/stage-insets";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { useViewStore } from "@/store/view-store";
import { cameraViewFor, type CameraViewId } from "./camera";
import { SceneCapture, type SceneSnapshot } from "./SceneCapture";
import { SceneCanvas } from "./SceneCanvas";
import { useSceneQuality } from "./scene-quality";

export interface ReadOnlySceneProps {
  manifest: ModelManifest | null;
  /** A vista da câmera, que mora na casca da página (o controle fica no cabeçalho). */
  view: CameraViewId;
  /**
   * Recebe a captura da cena na vista escolhida (para o card de imagem) e
   * null quando o canvas sai.
   */
  onSnapshotReady?: (snapshot: SceneSnapshot | null) => void;
  /**
   * A interface por cima do palco (página do setup): a câmera centra o setup
   * no espaço livre. Sem ele, no centro do canvas.
   */
  frame?: StageFrame;
  /** Primeiro quadro com a cena inteira (`SceneCanvas`): o palco tira o carregamento. */
  onReady?: () => void;
}

/**
 * A cena do store sem a camada de edição: nada por cima do canvas. Vista,
 * luz e qualidade são escolhidas fora, na casca da página; a luz e a
 * qualidade chegam pelas preferências guardadas no navegador. As peças vêm
 * do cache do store; peça que o catálogo não tem não aparece.
 */
export function ReadOnlyScene({ manifest, view, onSnapshotReady, frame, onReady }: ReadOnlySceneProps) {
  const scene = useSceneStore((state) => state.scene);
  const products = useSceneStore((state) => state.products);
  const lighting = useViewStore((state) => state.lighting);
  const markEffectsFailed = useViewStore((state) => state.markEffectsFailed);
  const quality = useSceneQuality();
  const assembled = useMemo(
    () => assembleScene(scene, (id) => products.get(id), manifest),
    [scene, products, manifest],
  );
  const desk = resolveDeskModel(scene.mesa.modelo);

  return (
    <SceneCanvas
      scene={scene}
      view={view}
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
      frame={frame}
      onReady={onReady}
    >
      {onSnapshotReady && (
        // A direção da vista da tela: a 3/4 própria da mesa, se ela tiver uma.
        <SceneCapture
          view={cameraViewFor(view, desk, scene.prateleira !== undefined)}
          items={assembled.items}
          desk={desk}
          onReady={onSnapshotReady}
        />
      )}
    </SceneCanvas>
  );
}
