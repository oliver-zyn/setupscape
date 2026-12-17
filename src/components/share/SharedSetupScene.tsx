"use client";

import type { CameraViewId } from "@/components/scene/camera-views";
import type { ModelManifest } from "@/lib/models/manifest";
import type { LightingMode } from "@/lib/scene/lighting-mode";
import type { Scene } from "@/lib/scene/schema";
import type { StageFrame } from "@/lib/ui/stage-insets";
import { SceneErrorBoundary } from "@/components/scene/SceneErrorBoundary";
import { SceneReveal } from "@/components/scene/SceneReveal";
import { ReadOnlySceneView } from "@/components/scene/SceneView";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { useShareCard } from "./ShareCardProvider";
import styles from "./share.module.css";

/** O setup do link, lido no servidor: o que a cena precisa para desenhar. */
export interface SharedSetupSceneData {
  slug: string;
  scene: Scene;
  manifest: ModelManifest | null;
}

interface SharedSetupSceneProps extends SharedSetupSceneData {
  /** A vista de partida da câmera, escolhida no cabeçalho da página (ou na gaveta, no celular). */
  view: CameraViewId;
  /** Muda a cada vista pedida, mesmo a de agora: a câmera volta para ela. */
  viewRequest: number;
  /** A pessoa girou ou aproximou a câmera. */
  onCameraMove: () => void;
  /** A interface por cima do palco: a câmera centra o setup no espaço livre. */
  frame: StageFrame;
  /** A interface já foi medida no modo certo: a cena pode montar (`SceneReveal`). */
  framed: boolean;
  /** Dia ou noite, escolhido na casca (a luz do setup, até a pessoa trocar). */
  lighting: LightingMode;
}

/**
 * A cena 3D do link público, só leitura, ocupando o palco inteiro, sem
 * nenhum controle por cima (vista e luz ficam na casca). O store
 * é refeito para cada slug. A captura da cena vai para o menu do card de
 * imagem. Até o primeiro quadro completo, o carregamento.
 */
export function SharedSetupScene({
  slug,
  scene,
  manifest,
  view,
  viewRequest,
  onCameraMove,
  frame,
  framed,
  lighting,
}: SharedSetupSceneProps) {
  const { setSnapshot, markSceneFailed } = useShareCard();
  return (
    <SceneStoreProvider key={slug} scene={scene}>
      <section className={styles.stage} aria-label="Cena 3D do setup" data-shortcut-scope="">
        <SceneErrorBoundary onError={markSceneFailed}>
          <SceneReveal framed={framed}>
            {(onReady) => (
              <ReadOnlySceneView
                manifest={manifest}
                view={view}
                viewRequest={viewRequest}
                onCameraMove={onCameraMove}
                onSnapshotReady={setSnapshot}
                frame={frame}
                onReady={onReady}
                lighting={lighting}
              />
            )}
          </SceneReveal>
        </SceneErrorBoundary>
      </section>
    </SceneStoreProvider>
  );
}
