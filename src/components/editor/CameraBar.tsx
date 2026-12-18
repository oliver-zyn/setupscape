"use client";

import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import type { ComponentType } from "react";
import { CAMERA_VIEW_IDS, CAMERA_VIEWS, type CameraViewId } from "@/components/scene/camera-views";
import { MoonIcon, SunIcon } from "@/components/ui/icons";
import { LIGHTING_LABELS, LIGHTING_MODES, type LightingMode } from "@/lib/scene/lighting-mode";
import { LIGHTING_SHORTCUT, VIEW_SHORTCUT } from "@/lib/ui/scene-shortcuts";
import styles from "./CameraBar.module.css";

/** "Por dentro": o modo interior do PC, ao lado das vistas de fora. */
export const INSIDE_VIEW = "dentro";
export type CameraBarView = CameraViewId | typeof INSIDE_VIEW;

interface CameraBarProps {
  /** Frente, 3/4 ou, no interior do PC, Por dentro; `null` depois que a pessoa mexe na câmera. */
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

/** A barra da câmera: vista e luz, cada uma um grupo de alternância (setas dentro, Tab para o outro). */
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

/** O nome falado de cada vista, começando pelo texto visível ("3/4 (três quartos)"). */
function viewSpoken(view: CameraBarView): string | undefined {
  if (view === INSIDE_VIEW) return "Por dentro do PC";
  const { label, spokenHint } = CAMERA_VIEWS[view];
  return spokenHint ? `${label} (${spokenHint})` : undefined;
}
