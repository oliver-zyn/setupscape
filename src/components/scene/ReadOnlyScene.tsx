"use client";

import { useMemo, useState } from "react";
import type { ModelManifest } from "@/lib/models/manifest";
import { assembleScene } from "@/lib/scene/assembly";
import { resolveDeskModel } from "@/lib/scene/desks";
import type { StageFrame } from "@/lib/ui/stage-insets";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { useViewStore } from "@/store/view-store";
import { cameraViewFor, DEFAULT_CAMERA_VIEW, type CameraViewId } from "./camera";
import { CameraViewToggle } from "./CameraViewToggle";
import { LightingToggle } from "./LightingToggle";
import { QualityMenu } from "./QualityMenu";
import { SceneCapture, type SceneSnapshot } from "./SceneCapture";
import { SceneCanvas } from "./SceneCanvas";
import { useSceneQuality } from "./scene-quality";

export interface ReadOnlySceneProps {
  manifest: ModelManifest | null;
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
 * A cena do store sem a camada de edição (sem marcadores nem rótulos), só
 * com a troca de vista da câmera e de luz (dia ou noite, guardada no
 * navegador). As peças vêm do cache do store; peça que o catálogo não tem
 * não aparece.
 */
export function ReadOnlyScene({ manifest, onSnapshotReady, frame, onReady }: ReadOnlySceneProps) {
  const scene = useSceneStore((state) => state.scene);
  const products = useSceneStore((state) => state.products);
  const [view, setView] = useState<CameraViewId>(DEFAULT_CAMERA_VIEW);
  const lighting = useViewStore((state) => state.lighting);
  const setLighting = useViewStore((state) => state.setLighting);
  const setQuality = useViewStore((state) => state.setQuality);
  const markEffectsFailed = useViewStore((state) => state.markEffectsFailed);
  const quality = useSceneQuality();
  const assembled = useMemo(
    () => assembleScene(scene, (id) => products.get(id), manifest),
    [scene, products, manifest],
  );

  return (
    <>
      <SceneCanvas
        scene={scene}
        view={view}
        lighting={lighting}
        quality={quality.settings}
        onEffectsUnsupported={markEffectsFailed}
        manifest={manifest}
        items={assembled.items}
        frame={frame}
        onReady={onReady}
      >
        {onSnapshotReady && (
          // A mesma vista da tela: a 3/4 própria da mesa, se ela tiver uma.
          <SceneCapture
            view={cameraViewFor(view, resolveDeskModel(scene.mesa.modelo))}
            onReady={onSnapshotReady}
          />
        )}
      </SceneCanvas>
      <CameraViewToggle value={view} onChange={setView} />
      <LightingToggle value={lighting} onChange={setLighting} />
      <QualityMenu
        preference={quality.preference}
        level={quality.level}
        deviceLevel={quality.deviceLevel}
        effectsFailed={quality.effectsFailed}
        onChange={setQuality}
      />
    </>
  );
}
