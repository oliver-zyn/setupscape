"use client";

import type { ReactNode } from "react";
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
  /** Há sessão: o setup salvo fica na conta. */
  signedIn: boolean;
  /** Aviso de cópia ("Montar o meu"). */
  baseStatus: BaseScene["status"];
  /** Entrar ou a conta, renderizada no servidor. */
  account: ReactNode;
  /** Os setups prontos da galeria (data/presets). */
  presets: readonly EditorPreset[];
  /** Primeira visita: a galeria de setups prontos abre sozinha. */
  galleryOnArrival: boolean;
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
