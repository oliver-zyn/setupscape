import { useId } from "react";
import { MONITOR_STANDS, type MonitorStand } from "@/lib/scene/slots";
import styles from "./picker.module.css";

const LABELS: Readonly<Record<MonitorStand, string>> = {
  pe: "Pé",
  braco: "Braço",
};

interface MonitorStandPickerProps {
  value: MonitorStand;
  /** Dois monitores: o texto de apoio diz que a escolha vale para os dois. */
  paired: boolean;
  onChange: (suporte: MonitorStand) => void;
}

/**
 * Pé ou braço articulado, para o grupo inteiro de monitores, nas mesmas
 * pílulas da orientação. O nome do grupo para o leitor de tela é sempre
 * "Suporte do monitor".
 */
export function MonitorStandPicker({ value, paired, onChange }: MonitorStandPickerProps) {
  const name = useId();
  const hintId = useId();
  return (
    <fieldset className={styles.picker} aria-describedby={paired ? hintId : undefined}>
      <legend className={styles.legend}>
        Suporte<span className="visually-hidden"> do monitor</span>
      </legend>
      <div className={styles.options}>
        {MONITOR_STANDS.map((suporte) => (
          <label key={suporte} className={styles.choice}>
            <input
              type="radio"
              name={name}
              value={suporte}
              checked={suporte === value}
              onChange={() => onChange(suporte)}
            />
            {LABELS[suporte]}
          </label>
        ))}
      </div>
      {paired && (
        <p id={hintId} className={styles.reason}>
          Vale para os dois monitores.
        </p>
      )}
    </fieldset>
  );
}
