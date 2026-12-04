import { useId } from "react";
import type { MonitorQuantity } from "@/lib/scene/edit";
import { MONITOR_QUANTITIES } from "@/lib/scene/slots";
import styles from "./picker.module.css";

interface MonitorQuantityPickerProps {
  value: MonitorQuantity;
  onChange: (quantidade: MonitorQuantity) => void;
}

/** Um ou dois monitores iguais lado a lado. */
export function MonitorQuantityPicker({ value, onChange }: MonitorQuantityPickerProps) {
  const name = useId();
  return (
    <fieldset className={styles.picker}>
      <legend className={styles.legend}>Quantidade</legend>
      <div className={styles.options}>
        {MONITOR_QUANTITIES.map((quantidade) => (
          <label key={quantidade} className={styles.choice}>
            <input
              type="radio"
              name={name}
              value={quantidade}
              checked={value === quantidade}
              onChange={() => onChange(quantidade)}
            />
            {quantidade === 1 ? "1 monitor" : `${quantidade} monitores`}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
