import { useId } from "react";
import { MONITOR_ORIENTATIONS, type MonitorOrientation } from "@/lib/scene/slots";
import panel from "./panel.module.css";
import styles from "./picker.module.css";

const LABELS: Readonly<Record<MonitorOrientation, string>> = {
  paisagem: "Paisagem",
  retrato: "Retrato",
};

interface MonitorOrientationPickerProps {
  /** Nome do monitor na legenda ("Monitor 1"), para os dois grupos não terem o mesmo nome. */
  monitorLabel: string;
  value: MonitorOrientation;
  /** Por que a opção está bloqueada; sem motivo, ela fica livre. */
  blocked: Readonly<Partial<Record<MonitorOrientation, string>>>;
  onChange: (orientacao: MonitorOrientation) => void;
}

/**
 * Paisagem ou retrato. A opção que não dá fica com `aria-disabled` e não
 * muda nada: continua focável, e o leitor de tela lê o motivo ligado a ela.
 */
export function MonitorOrientationPicker({
  monitorLabel,
  value,
  blocked,
  onChange,
}: MonitorOrientationPickerProps) {
  const name = useId();
  const reasonId = useId();
  const reasons = MONITOR_ORIENTATIONS.flatMap((orientacao) => {
    const reason = blocked[orientacao];
    return reason && orientacao !== value ? [reason] : [];
  });
  return (
    <fieldset className={styles.picker}>
      <legend className={styles.legend}>
        Orientação<span className={panel.visuallyHidden}> do {monitorLabel.toLowerCase()}</span>
      </legend>
      <div className={styles.options}>
        {MONITOR_ORIENTATIONS.map((orientacao) => {
          const disabled = orientacao !== value && blocked[orientacao] !== undefined;
          return (
            <label key={orientacao} className={styles.choice} data-disabled={disabled || undefined}>
              <input
                type="radio"
                name={name}
                value={orientacao}
                checked={orientacao === value}
                aria-disabled={disabled || undefined}
                aria-describedby={disabled ? reasonId : undefined}
                onChange={() => {
                  if (!disabled) onChange(orientacao);
                }}
              />
              {LABELS[orientacao]}
            </label>
          );
        })}
      </div>
      {reasons.length > 0 && (
        <p id={reasonId} className={styles.reason}>
          {reasons.join(" ")}
        </p>
      )}
    </fieldset>
  );
}
