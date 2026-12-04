import { CAMERA_VIEW_IDS, CAMERA_VIEWS, type CameraViewId } from "./camera";
import styles from "./CameraViewToggle.module.css";

interface CameraViewToggleProps {
  value: CameraViewId;
  onChange: (view: CameraViewId) => void;
}

/** Botões segmentados no canto da cena para alternar entre as vistas fixas. */
export function CameraViewToggle({ value, onChange }: CameraViewToggleProps) {
  return (
    <div className={styles.toggle} role="group" aria-label="Ângulo da câmera">
      {CAMERA_VIEW_IDS.map((id) => (
        <button
          key={id}
          type="button"
          className={styles.option}
          aria-pressed={id === value}
          onClick={() => onChange(id)}
        >
          {CAMERA_VIEWS[id].label}
          {CAMERA_VIEWS[id].spokenHint && (
            <span className={styles.visuallyHidden}>
              {` (${CAMERA_VIEWS[id].spokenHint})`}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
