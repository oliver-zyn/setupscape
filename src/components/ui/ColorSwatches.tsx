"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { useId, useState, type CSSProperties } from "react";
import {
  colorInputValue,
  normalizeHexColor,
  type ColorPalette,
  type ColorSwatch,
} from "@/lib/panel/colors";
import { FieldHead } from "./Field";
import { CheckIcon, PlusIcon } from "./icons";
import styles from "./controls.module.css";

/** Nome da escolha sem cor própria quando a cor do padrão não está na paleta. */
export const DEFAULT_COLOR_LABEL = "Padrão";

/** Nome da cor livre, a que não está na paleta. */
export const CUSTOM_COLOR_LABEL = "Outra cor";

/** Chave da amostra do padrão quando ele não está na paleta; da cor livre, a outra. */
const DEFAULT_KEY = "padrao";
const CUSTOM_KEY = "livre";

interface ColorSwatchesProps {
  label: string;
  /** Complemento do nome só para o leitor de tela ("do teclado"). */
  spokenSuffix?: string;
  palette: ColorPalette;
  /** A cor escolhida; `null` é o padrão (sem o campo na cena). */
  value: string | null;
  /** A cor do padrão, que pinta a amostra dele. */
  defaultColor: string;
  onChange: (hex: string) => void;
  /**
   * Volta ao padrão (tira o campo). Com ele, a amostra do padrão vem marcada
   * quando não há escolha e escolhê-la volta ao "sem escolha". Sem ele (a
   * parede, a mesa), toda amostra grava a cor.
   */
  onReset?: () => void;
  /** Nome do padrão quando a cor dele não está na paleta. */
  defaultLabel?: string;
}

interface ShownSwatch extends ColorSwatch {
  key: string;
}

/**
 * Cor de uma peça: as amostras curadas do lugar num grupo de rádios (setas
 * trocam), com o nome da escolhida ao lado do rótulo, e o "+", que mostra o
 * resto da paleta e a cor livre. A escolhida tem anel interno e marca; o
 * foco, o anel de fora.
 */
export function ColorSwatches({
  label,
  spokenSuffix,
  palette,
  value,
  defaultColor,
  onChange,
  onReset,
  defaultLabel = DEFAULT_COLOR_LABEL,
}: ColorSwatchesProps) {
  const labelId = useId();
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const chosen = value === null ? null : normalizeHexColor(value);
  const defaultHex = normalizeHexColor(defaultColor) ?? defaultColor;
  const inPalette = (hex: string | null) => palette.colors.some((swatch) => swatch.hex === hex);
  const defaultSwatch: ShownSwatch | null =
    onReset && !inPalette(defaultHex) ? { key: DEFAULT_KEY, label: defaultLabel, hex: defaultHex } : null;
  const customSwatch: ShownSwatch | null =
    chosen !== null && !inPalette(chosen) ? { key: CUSTOM_KEY, label: CUSTOM_COLOR_LABEL, hex: chosen } : null;

  const selectedKey =
    customSwatch?.key ?? chosen ?? (defaultSwatch ? DEFAULT_KEY : defaultHex);
  const paletteSwatches = palette.colors
    .filter((swatch) => open || palette.shown.includes(swatch.hex) || swatch.hex === selectedKey)
    .map((swatch) => ({ ...swatch, key: swatch.hex }));
  const swatches = [defaultSwatch, ...paletteSwatches, customSwatch].filter(
    (swatch): swatch is ShownSwatch => swatch !== null,
  );
  const selectedName = swatches.find((swatch) => swatch.key === selectedKey)?.label;

  function choose(key: unknown) {
    if (key === CUSTOM_KEY || key === selectedKey) return;
    if (key === DEFAULT_KEY || (onReset && key === defaultHex)) {
      onReset?.();
      return;
    }
    if (typeof key === "string") onChange(key);
  }

  return (
    <Collapsible.Root open={open} onOpenChange={setOpen} className={styles.field}>
      <FieldHead labelId={labelId} label={label} spokenSuffix={spokenSuffix} value={selectedName} />
      <div className={styles.swatchRow}>
        <RadioGroup
          aria-labelledby={labelId}
          className={styles.swatches}
          value={selectedKey}
          onValueChange={choose}
        >
          {swatches.map((swatch) => (
            <Radio.Root
              key={swatch.key}
              value={swatch.key}
              className={styles.swatch}
              aria-label={swatch.label}
              title={swatch.label}
              data-light={isLight(swatch.hex) || undefined}
              style={{ "--swatch": swatch.hex } as CSSProperties}
            >
              <span className={styles.swatchDot}>
                <CheckIcon />
              </span>
            </Radio.Root>
          ))}
        </RadioGroup>
        <Collapsible.Trigger className={styles.swatchMore} aria-label="Mais cores" title="Mais cores">
          <span className={styles.swatchDot}>
            <PlusIcon />
          </span>
        </Collapsible.Trigger>
      </div>
      <Collapsible.Panel className={styles.swatchPanel}>
        <label htmlFor={inputId} className={styles.anyColor}>
          Qualquer cor
          <input
            id={inputId}
            type="color"
            className={styles.colorInput}
            value={colorInputValue(chosen, defaultHex)}
            onChange={(event) => {
              const hex = normalizeHexColor(event.target.value);
              if (hex !== null) onChange(hex);
            }}
          />
        </label>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

/** Cor clara: a marca da escolha vai escura por cima dela. */
function isLight(hex: string): boolean {
  const value = Number.parseInt(hex.slice(1), 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => {
    const linear = channel / 255;
    return linear <= 0.03928 ? linear / 12.92 : ((linear + 0.055) / 1.055) ** 2.4;
  });
  const [red = 0, green = 0, blue = 0] = channels;
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.45;
}
