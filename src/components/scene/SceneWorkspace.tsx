"use client";

import { PresetsContext } from "@/components/groups/presets-context";
import { ShareCardProvider } from "@/components/share/ShareCardProvider";
import { EditorShell } from "@/components/shell/EditorShell";
import type { ModelManifest } from "@/lib/models/manifest";
import type { EditorPreset } from "@/lib/presets/schema";
import type { Scene } from "@/lib/scene/schema";
import type { BaseScene } from "@/lib/setups/shared-setup";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";

interface SceneWorkspaceProps {
  /** Cena inicial: depois da montagem, a cena vive no store. */
  scene: Scene;
  /** Manifesto dos modelos lido no servidor; `null` deixa tudo em caixas. */
  manifest: ModelManifest | null;
  /** Aviso de cópia ("Montar o meu"); só no editor vazio a galeria de setups prontos abre sozinha. */
  baseStatus: BaseScene["status"];
  /** Os setups prontos da galeria (data/presets). */
  presets: readonly EditorPreset[];
}

/**
 * O editor: a casca (cena, cartão do grupo, doca, cabeçalho) ligada ao store da cena e à
 * captura da cena, que o salvar usa para a prévia do link.
 */
export function SceneWorkspace({ scene, presets, ...shell }: SceneWorkspaceProps) {
  return (
    <SceneStoreProvider scene={scene}>
      <ShareCardProvider>
        <PresetsContext value={presets}>
          <EditorShell {...shell} />
        </PresetsContext>
      </ShareCardProvider>
    </SceneStoreProvider>
  );
}
