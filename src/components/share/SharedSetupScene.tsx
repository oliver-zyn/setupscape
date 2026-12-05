"use client";

import type { CameraViewId } from "@/components/scene/camera";
import type { PublicProduct } from "@/lib/catalog/api";
import type { ModelManifest } from "@/lib/models/manifest";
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
  /** Peças da cena lidas no servidor (só os campos públicos). */
  products: readonly PublicProduct[];
  manifest: ModelManifest | null;
}

interface SharedSetupSceneProps extends SharedSetupSceneData {
  /** A vista da câmera, escolhida no cabeçalho da página (ou na gaveta, no celular). */
  view: CameraViewId;
  /** A interface por cima do palco: a câmera centra o setup no espaço livre. */
  frame: StageFrame;
  /** A interface já foi medida no modo certo: a cena pode montar (`SceneReveal`). */
  framed: boolean;
}

/**
 * A cena 3D do link público, só leitura, ocupando o palco inteiro, sem
 * nenhum controle por cima (vista, luz e qualidade ficam na casca). O store
 * nasce com as peças vindas do servidor (nada de buscar o catálogo no
 * navegador) e é refeito para cada slug. A captura da cena vai para o menu
 * do card de imagem. Até o primeiro quadro completo, o carregamento.
 */
export function SharedSetupScene({
  slug,
  scene,
  products,
  manifest,
  view,
  frame,
  framed,
}: SharedSetupSceneProps) {
  const { setSnapshot, markSceneFailed } = useShareCard();
  return (
    <SceneStoreProvider key={slug} scene={scene} products={products}>
      <section className={styles.stage} aria-label="Cena 3D do setup" data-shortcut-scope="">
        <SceneErrorBoundary onError={markSceneFailed}>
          <SceneReveal framed={framed}>
            {(onReady) => (
              <ReadOnlySceneView
                manifest={manifest}
                view={view}
                onSnapshotReady={setSnapshot}
                frame={frame}
                onReady={onReady}
              />
            )}
          </SceneReveal>
        </SceneErrorBoundary>
      </section>
    </SceneStoreProvider>
  );
}
