import { useId } from "react";
import styles from "./picker.module.css";

export interface PickerOption<T extends string | number> {
  value: T;
  label: string;
  /** Medida (polegadas, centímetros): o rótulo vai na mono. */
  measure?: boolean;
  /** Por que a opção não dá; sem motivo, ela fica livre. */
  blocked?: string | null;
}

interface OptionPickerProps<T extends string | number> {
  legend: string;
  /** Complemento da legenda só para o leitor de tela ("do monitor 2"). */
  spokenSuffix?: string;
  options: readonly PickerOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

/**
 * Uma escolha entre poucas opções (formato, tamanho, estilo), nas pílulas
 * do painel: rádios nativos com o mesmo nome, e as setas passam de uma
 * opção a outra. A opção que não dá fica com `aria-disabled` e não muda
 * nada: continua focável, e o motivo, em texto logo abaixo, é a descrição
 * dela. A escolhida nunca fica bloqueada.
 */
export function OptionPicker<T extends string | number>({
  legend,
  spokenSuffix,
  options,
  value,
  onChange,
}: OptionPickerProps<T>) {
  const name = useId();
  const reasonId = useId();
  const blocked = options.filter((option) => option.value !== value && option.blocked);
  const reasons = [...new Set(blocked.map((option) => option.blocked))];
  return (
    <fieldset className={styles.picker}>
      <legend className={styles.legend}>
        {legend}
        {spokenSuffix && <span className="visually-hidden"> {spokenSuffix}</span>}
      </legend>
      <div className={styles.options}>
        {options.map((option) => {
          const disabled = blocked.includes(option);
          return (
            <label key={option.value} className={styles.choice} data-disabled={disabled || undefined}>
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={option.value === value}
                aria-disabled={disabled || undefined}
                aria-describedby={disabled ? reasonId : undefined}
                onChange={() => {
                  if (!disabled) onChange(option.value);
                }}
              />
              {option.measure ? <span className={styles.measure}>{option.label}</span> : option.label}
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
