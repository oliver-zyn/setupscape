"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { CAMERA_VIEW_IDS, CAMERA_VIEWS, type CameraViewId } from "@/components/scene/camera-views";
import { LIGHTING_LABELS, LIGHTING_MODES, type LightingMode } from "@/lib/scene/lighting-mode";
import { isInShortcutScope } from "@/lib/ui/shortcut-scope";
import { nextOption, sceneShortcutOf, type SceneShortcut } from "@/lib/ui/scene-shortcuts";
import { isBackslashShortcut, keyBelongsElsewhere } from "@/lib/ui/shortcuts";

interface ShellShortcutsOptions {
  /** `\`: no editor, entra e sai do modo de visualização; na página do setup, mostra e esconde o painel. */
  onBackslash: () => void;
  /** A vista da câmera, que mora na casca. */
  view: CameraViewId;
  /** A pessoa girou ou aproximou a câmera: `V` volta para a vista de partida, em vez de trocar. */
  viewMoved?: boolean;
  onViewChange: (view: CameraViewId) => void;
  /** Dia ou noite, como a casca mostra agora. */
  lighting: LightingMode;
  onLightingChange: (lighting: LightingMode) => void;
  /** Com o interior do PC aberto, `V` só fecha ele e volta à vista de antes (`onExitInterior`). */
  interiorOpen?: boolean;
  onExitInterior?: () => void;
  /**
   * Esc fora de diálogo, menu e campo de texto (que têm o Esc deles):
   * devolve se fez algo, e só então a tecla para ali.
   */
  onEscape?: () => boolean;
}

/**
 * Os atalhos de teclado das cascas (editor e página do setup): `\`, `V`
 * para alternar a vista (com a câmera girada, para voltar à de partida) e
 * `L`, a luz, só com o foco no palco, na interface por cima dele ou no
 * cabeçalho; e Esc. Devolve o que `V` e `L` acabaram de trocar, para a
 * região de status da casca: o leitor de tela ouve a escolha nova.
 */
export function useShellShortcuts({
  onBackslash,
  view,
  viewMoved = false,
  onViewChange,
  lighting,
  onLightingChange,
  interiorOpen = false,
  onExitInterior,
  onEscape,
}: ShellShortcutsOptions): string {
  const [announcement, setAnnouncement] = useState("");

  function runSceneShortcut(shortcut: SceneShortcut) {
    if (shortcut === "vista" && interiorOpen && onExitInterior) {
      onExitInterior();
      setAnnouncement(`Vista: ${CAMERA_VIEWS[view].spokenHint ?? CAMERA_VIEWS[view].label}`);
      return;
    }
    if (shortcut === "vista") {
      const next = viewMoved ? view : nextOption(CAMERA_VIEW_IDS, view);
      onViewChange(next);
      setAnnouncement(`Vista: ${CAMERA_VIEWS[next].spokenHint ?? CAMERA_VIEWS[next].label}`);
      return;
    }
    const next = nextOption(LIGHTING_MODES, lighting);
    onLightingChange(next);
    setAnnouncement(`Luz: ${LIGHTING_LABELS[next]}`);
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape") {
      if (event.defaultPrevented || keyBelongsElsewhere(event.target) || !onEscape) return;
      if (onEscape()) event.preventDefault();
      return;
    }
    // Atalho de tecla única só com o foco no palco ou na interface (WCAG 2.1.4).
    if (!isInShortcutScope(event.target)) {
      return;
    }
    if (isBackslashShortcut(event)) {
      event.preventDefault();
      onBackslash();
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
