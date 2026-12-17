"use client";

import { Switch } from "@base-ui/react/switch";
import { useId } from "react";
import styles from "./controls.module.css";

interface SwitchRowProps {
  label: string;
  /** O que o estado da vez quer dizer ("Desligado, o PC segue a luz do quarto"). */
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Por que não dá para mudar agora; com ele, o interruptor fica focável e parado. */
  blocked?: string | null;
}

/**
 * Liga e desliga, numa linha inteira clicável: o rótulo e o texto de apoio
 * à esquerda, o interruptor da Base UI à direita.
 */
export function SwitchRow({ label, hint, checked, onChange, blocked = null }: SwitchRowProps) {
  const labelId = useId();
  const hintId = useId();
  const note = blocked ?? hint;
  return (
    <label className={styles.switchRow} data-blocked={blocked ? "" : undefined}>
      <span className={styles.switchText}>
        <span id={labelId} className={styles.switchLabel}>
          {label}
        </span>
        {note && (
          <span id={hintId} className={styles.switchHint}>
            {note}
          </span>
        )}
      </span>
      <Switch.Root
        className={styles.switch}
        checked={checked}
        aria-labelledby={labelId}
        aria-disabled={blocked ? true : undefined}
        aria-describedby={note ? hintId : undefined}
        onCheckedChange={(next) => {
          if (!blocked) onChange(next);
        }}
      >
        <Switch.Thumb className={styles.switchThumb} />
      </Switch.Root>
    </label>
  );
}
