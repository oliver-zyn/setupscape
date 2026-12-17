"use client";

import { Toggle } from "@base-ui/react/toggle";
import { useId, type ReactNode } from "react";
import { fullReason, type BlockReason } from "./choice";
import { FieldHead, FieldNote } from "./Field";
import { CheckIcon, PlusIcon } from "./icons";
import styles from "./controls.module.css";

export interface Chip<T extends string> {
  value: T;
  label: string;
  pressed: boolean;
  /** Por que não liga agora; ligado, o chip nunca fica bloqueado (dá para apagar). */
  blocked?: BlockReason | null;
}

interface ToggleChipsProps<T extends string> {
  label: string;
  spokenSuffix?: string;
  chips: readonly Chip<T>[];
  onChange: (value: T, pressed: boolean) => void;
  /** Avisos embaixo dos chips (uma fita acesa que não aparece). */
  notes?: ReactNode;
}

/**
 * Liga e desliga várias coisas do mesmo tipo, em chips (Toggle da Base
 * UI, com `aria-pressed`): as fitas de LED. O chip bloqueado continua
 * focável, com `aria-disabled` e o motivo ligado a ele.
 */
export function ToggleChips<T extends string>({ label, spokenSuffix, chips, onChange, notes }: ToggleChipsProps<T>) {
  const labelId = useId();
  const reasonId = useId();
  const blocked = chips.filter((chip) => !chip.pressed && chip.blocked);
  return (
    <div className={styles.field}>
      <FieldHead labelId={labelId} label={label} spokenSuffix={spokenSuffix} />
      <div role="group" aria-labelledby={labelId} className={styles.chips}>
        {chips.map((chip) => {
          const isBlocked = blocked.includes(chip);
          return (
            <Toggle
              key={chip.value}
              className={styles.chip}
              pressed={chip.pressed}
              aria-disabled={isBlocked || undefined}
              aria-describedby={isBlocked ? `${reasonId}-${chip.value}` : undefined}
              data-blocked={isBlocked ? "" : undefined}
              onPressedChange={(pressed) => {
                if (!isBlocked) onChange(chip.value, pressed);
              }}
            >
              {chip.pressed ? <CheckIcon /> : <PlusIcon />}
              {chip.label}
            </Toggle>
          );
        })}
      </div>
      {blocked.map((chip) => (
        <FieldNote key={chip.value} id={`${reasonId}-${chip.value}`}>
          {chip.blocked ? fullReason(chip.blocked) : null}
        </FieldNote>
      ))}
      {notes}
    </div>
  );
}
