"use client";

import { useId, type CSSProperties } from "react";
import styles from "./controls.module.css";
import range from "./Range.module.css";

interface RangeProps {
  label: string;
  /** Complemento do nome só para o leitor de tela ("da luz do quarto"). */
  spokenSuffix?: string;
  /** De 0 a 100. */
  value: number;
  step?: number;
  onChange: (value: number) => void;
}

/**
 * Porcentagem num controle deslizante nativo: setas e Page Up/Down pelo
 * teclado, o valor falado em porcentagem e escrito ao lado do rótulo (só
 * para quem vê: o leitor de tela já ouve o do controle).
 */
export function Range({ label, spokenSuffix, value, step = 5, onChange }: RangeProps) {
  const inputId = useId();
  return (
    <div className={styles.field}>
      <div className={styles.head}>
        <label htmlFor={inputId} className={styles.label}>
          {label}
          {spokenSuffix && <span className="visually-hidden"> {spokenSuffix}</span>}
        </label>
        <span className={`${styles.value} ${styles.measure}`} aria-hidden="true">
          {value}%
        </span>
      </div>
      <input
        data-base-ui-swipe-ignore="x"
        id={inputId}
        type="range"
        className={range.range}
        min={0}
        max={100}
        step={step}
        value={value}
        aria-valuetext={`${value}%`}
        style={{ "--fill": `${value}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}
