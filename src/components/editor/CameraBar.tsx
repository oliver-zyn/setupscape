"use client";

import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import type { ComponentType } from "react";
import { CAMERA_VIEW_IDS, CAMERA_VIEWS, type CameraViewId } from "@/components/scene/camera-views";
import { MoonIcon, SunIcon } from "@/components/ui/icons";
import { LIGHTING_LABELS, LIGHTING_MODES, type LightingMode } from "@/lib/scene/lighting-mode";
import { LIGHTING_SHORTCUT, VIEW_SHORTCUT } from "@/lib/ui/scene-shortcuts";
import styles from "./CameraBar.module.css";

/** "Por dentro": o modo interior do PC (013), ao lado das vistas de fora. */
export const INSIDE_VIEW = "dentro";
export type CameraBarView = CameraViewId | typeof INSIDE_VIEW;

interface CameraBarProps {
  /**
   * A vista de agora: Frente, 3/4 ou, no interior do PC, Por dentro;
   * `null` depois que a pessoa gira ou aproxima a câmera (nenhuma marcada).
   */
  view: CameraBarView | null;
  onViewChange: (view: CameraBarView) => void;
  /** Sem PC na cena, não há "Por dentro". */
  canGoInside: boolean;
  lighting: LightingMode;
  onLightingChange: (lighting: LightingMode) => void;
}

const LIGHTING_ICONS: Readonly<Record<LightingMode, ComponentType>> = {
  day: SunIcon,
  night: MoonIcon,
};

/**
 * A barra da câmera, sob a doca (no celular, acima da folha): a vista
 * (Frente, 3/4, Por dentro) e a luz (Dia, Noite). Cada grupo é um botão de
 * alternância só: as setas andam dentro dele, Tab passa ao outro. `V` e `L`
 * alternam de qualquer lugar da interface. Frente e 3/4 são pontos de
 * partida: depois que a pessoa mexe na câmera, nenhum fica marcado, e
 * clicar num deles volta para aquela vista.
 */
export function CameraBar({ view, onViewChange, canGoInside, lighting, onLightingChange }: CameraBarProps) {
  const views: CameraBarView[] = canGoInside ? [...CAMERA_VIEW_IDS, INSIDE_VIEW] : [...CAMERA_VIEW_IDS];
  return (
    <div className={styles.bar} role="group" aria-label="Câmera">
      <ToggleGroup
        className={styles.segment}
        aria-label="Vista"
        aria-keyshortcuts={VIEW_SHORTCUT}
        value={view === null ? [] : [view]}
        onValueChange={(next) => {
          const [chosen] = next as CameraBarView[];
          if (chosen !== undefined) onViewChange(chosen);
        }}
      >
        {views.map((id) => (
          <Toggle key={id} value={id} className={styles.option} aria-label={viewSpoken(id)}>
            {id === INSIDE_VIEW ? (
              <>
                <span className={styles.long}>Por dentro</span>
                <span className={styles.short}>Dentro</span>
              </>
            ) : (
              CAMERA_VIEWS[id].label
            )}
          </Toggle>
        ))}
      </ToggleGroup>
      <span className={styles.divider} aria-hidden="true" />
      <ToggleGroup
        className={styles.segment}
        aria-label="Luz"
        aria-keyshortcuts={LIGHTING_SHORTCUT}
        value={[lighting]}
        onValueChange={(next) => {
          const [chosen] = next as LightingMode[];
          if (chosen !== undefined) onLightingChange(chosen);
        }}
      >
        {LIGHTING_MODES.map((mode) => {
          const Icon = LIGHTING_ICONS[mode];
          return (
            <Toggle key={mode} value={mode} className={styles.option} aria-label={LIGHTING_LABELS[mode]}>
              <Icon />
              <span className={styles.long}>{LIGHTING_LABELS[mode]}</span>
            </Toggle>
          );
        })}
      </ToggleGroup>
    </div>
  );
}

/**
 * O nome falado de cada vista, sempre começando pelo texto visível: "3/4
 * (três quartos)", "Por dentro do PC" (no celular, só "Dentro" à mostra).
 */
function viewSpoken(view: CameraBarView): string | undefined {
  if (view === INSIDE_VIEW) return "Por dentro do PC";
  const { label, spokenHint } = CAMERA_VIEWS[view];
  return spokenHint ? `${label} (${spokenHint})` : undefined;
}
