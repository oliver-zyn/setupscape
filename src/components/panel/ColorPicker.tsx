import { useId, type CSSProperties, type ReactNode } from "react";
import { colorInputValue, normalizeHexColor, type ColorSwatch } from "@/lib/panel/colors";
import styles from "./picker.module.css";

/** Uma escolha sem cor própria, ao lado do botão de voltar (o RGB do PC: "Seguir a luz do quarto"). */
export interface ColorChoice {
  label: string;
  pressed: boolean;
  onSelect: () => void;
}

interface ColorPickerProps {
  legend: ReactNode;
  /** Cor escolhida; `null` é a cor original. */
  value: string | null;
  /** Cor mostrada no campo de cor quando não há escolha. */
  original: string;
  swatches: readonly ColorSwatch[];
  onChange: (cor: string) => void;
  /** Com esta ação aparece o botão de voltar ao sem escolha ("Cor original"). */
  onReset?: () => void;
  /** Texto desse botão, quando "sem escolha" não é a cor original (a luz do quarto: "Sem luz colorida"). */
  resetLabel?: string;
  /** Escolhas sem cor depois do botão de voltar; com uma delas ativa, nenhuma cor fica marcada. */
  choices?: readonly ColorChoice[];
}

const NO_CHOICES: readonly ColorChoice[] = [];

/**
 * Amostras da paleta, campo de cor livre e, nos itens, a volta à cor
 * original e as escolhas sem cor (`choices`).
 */
export function ColorPicker({
  legend,
  value,
  original,
  swatches,
  onChange,
  onReset,
  resetLabel = "Cor original",
  choices = NO_CHOICES,
}: ColorPickerProps) {
  const inputId = useId();
  const choicePressed = choices.some((choice) => choice.pressed);
  const current = value === null || choicePressed ? null : normalizeHexColor(value);
  const isCustom = current !== null && !swatches.some((swatch) => swatch.hex === current);

  return (
    <fieldset className={styles.picker}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.options}>
        {onReset && (
          <button
            type="button"
            className={styles.original}
            aria-pressed={current === null && !choicePressed}
            onClick={onReset}
          >
            {resetLabel}
          </button>
        )}
        {choices.map((choice) => (
          <button
            key={choice.label}
            type="button"
            className={styles.original}
            aria-pressed={choice.pressed}
            onClick={choice.onSelect}
          >
            {choice.label}
          </button>
        ))}
        {swatches.map((swatch) => (
          <button
            key={swatch.hex}
            type="button"
            className={styles.swatch}
            style={{ "--swatch": swatch.hex } as CSSProperties}
            aria-pressed={current === swatch.hex}
            aria-label={swatch.label}
            title={swatch.label}
            onClick={() => onChange(swatch.hex)}
          />
        ))}
        <span className={styles.custom} data-active={isCustom}>
          <label htmlFor={inputId} className="visually-hidden">
            Outra cor
          </label>
          <input
            id={inputId}
            type="color"
            className={styles.colorInput}
            value={colorInputValue(current, original)}
            title="Outra cor"
            onChange={(event) => {
              const cor = normalizeHexColor(event.target.value);
              if (cor !== null) onChange(cor);
            }}
          />
        </span>
      </div>
    </fieldset>
  );
}
