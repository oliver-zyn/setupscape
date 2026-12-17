"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { CAMERA_VIEW_IDS, CAMERA_VIEWS, type CameraViewId } from "@/components/scene/camera";
import { LIGHTING_LABELS, LIGHTING_MODES } from "@/lib/scene/lighting";
import { isPanelsShortcut } from "@/lib/ui/panels";
import { isInShortcutScope } from "@/lib/ui/shortcut-scope";
import { nextOption, sceneShortcutOf, type SceneShortcut } from "@/lib/ui/scene-shortcuts";
import { useViewStore } from "@/store/view-store";

interface ShellShortcutsOptions {
  /** `\`: mostra ou esconde os painéis (no celular, a gaveta). */
  onTogglePanels: () => void;
  /** A vista da câmera, que mora na casca. */
  view: CameraViewId;
  onViewChange: (view: CameraViewId) => void;
  /** Com o "Ver por dentro" aberto, `V` só fecha ele e volta à vista de antes (`onExitInterior`). */
  interiorOpen?: boolean;
  onExitInterior?: () => void;
}

/**
 * Os atalhos de teclado das cascas (editor e página do setup): `\` mostra e
 * esconde os painéis, `V` alterna a vista e `L`, a luz, em qualquer estado
 * dos painéis, mas só com o foco no palco, nos painéis ou no cabeçalho.
 * Devolve o que `V` e `L` acabaram de trocar, para a região de
 * status da casca: o leitor de tela ouve a escolha nova.
 */
export function useShellShortcuts({
  onTogglePanels,
  view,
  onViewChange,
  interiorOpen = false,
  onExitInterior,
}: ShellShortcutsOptions): string {
  const [announcement, setAnnouncement] = useState("");

  function runSceneShortcut(shortcut: SceneShortcut) {
    if (shortcut === "vista" && interiorOpen && onExitInterior) {
      onExitInterior();
      setAnnouncement(`Vista: ${CAMERA_VIEWS[view].spokenHint ?? CAMERA_VIEWS[view].label}`);
      return;
    }
    if (shortcut === "vista") {
      const next = nextOption(CAMERA_VIEW_IDS, view);
      onViewChange(next);
      setAnnouncement(`Vista: ${CAMERA_VIEWS[next].spokenHint ?? CAMERA_VIEWS[next].label}`);
      return;
    }
    const { lighting, setLighting } = useViewStore.getState();
    const next = nextOption(LIGHTING_MODES, lighting);
    setLighting(next);
    setAnnouncement(`Luz: ${LIGHTING_LABELS[next]}`);
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // Atalho de tecla única só com o foco no palco ou nos painéis (WCAG 2.1.4).
    if (!isInShortcutScope(event.target)) {
      return;
    }
    if (isPanelsShortcut(event)) {
      event.preventDefault();
      onTogglePanels();
      return;
    }
    const shortcut = sceneShortcutOf(event);
    if (shortcut !== null) {
      event.preventDefault();
      runSceneShortcut(shortcut);
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return announcement;
}
