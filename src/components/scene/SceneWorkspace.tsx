"use client";

import type { ReactNode } from "react";
import { PresetsContext } from "@/components/panel/presets-context";
import { ShareCardProvider } from "@/components/share/ShareCardProvider";
import { EditorShell } from "@/components/shell/EditorShell";
import type { ModelManifest } from "@/lib/models/manifest";
import type { ResolvedPreset } from "@/lib/presets/schema";
import type { Scene } from "@/lib/scene/schema";
import type { BaseScene } from "@/lib/setups/shared-setup";
import type { PanelsState } from "@/lib/ui/panels";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";

interface SceneWorkspaceProps {
  /** Cena inicial: depois da montagem, a cena vive no store. */
  scene: Scene;
  /** Manifesto dos modelos lido no servidor; `null` deixa tudo em caixas. */
  manifest: ModelManifest | null;
  /** Há sessão: o setup salvo fica na conta. */
  signedIn: boolean;
  /** Painéis à mostra ou escondidos, do cookie. */
  initialPanels: PanelsState;
  /** Aviso de cópia ("Montar o meu"). */
  baseStatus: BaseScene["status"];
  /** Entrar ou a conta, renderizada no servidor. */
  account: ReactNode;
  /** Os modelos de "Começar de um modelo", resolvidos com o catálogo. */
  presets: readonly ResolvedPreset[];
}

/**
 * O editor: a casca (cena, painéis, cabeçalho) ligada ao store da cena e à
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
