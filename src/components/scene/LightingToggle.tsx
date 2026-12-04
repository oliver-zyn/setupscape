import { LIGHTING_LABELS, LIGHTING_MODES, type LightingMode } from "@/lib/scene/lighting";
import styles from "./LightingToggle.module.css";

interface LightingToggleProps {
  value: LightingMode;
  onChange: (mode: LightingMode) => void;
}

/**
 * Botões segmentados logo abaixo dos de vista, para trocar a luz da cena
 * entre dia e noite. Independe do tema do site.
 */
export function LightingToggle({ value, onChange }: LightingToggleProps) {
  return (
    <div className={styles.toggle} role="group" aria-label="Luz da cena">
      {LIGHTING_MODES.map((mode) => (
        <button
          key={mode}
          type="button"
          className={styles.option}
          aria-pressed={mode === value}
          onClick={() => onChange(mode)}
        >
          {LIGHTING_LABELS[mode]}
        </button>
      ))}
    </div>
  );
}
