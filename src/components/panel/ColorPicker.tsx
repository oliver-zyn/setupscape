import { useId, type CSSProperties, type ReactNode } from "react";
import { colorInputValue, normalizeHexColor, type ColorSwatch } from "@/lib/panel/colors";
import styles from "./picker.module.css";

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
}

/** Amostras da paleta, campo de cor livre e, nos itens, a volta à cor original. */
export function ColorPicker({
  legend,
  value,
  original,
  swatches,
  onChange,
  onReset,
  resetLabel = "Cor original",
}: ColorPickerProps) {
  const inputId = useId();
  const current = value === null ? null : normalizeHexColor(value);
  const isCustom = current !== null && !swatches.some((swatch) => swatch.hex === current);

  return (
    <fieldset className={styles.picker}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.options}>
        {onReset && (
          <button
            type="button"
            className={styles.original}
            aria-pressed={current === null}
            onClick={onReset}
          >
            {resetLabel}
          </button>
        )}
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
