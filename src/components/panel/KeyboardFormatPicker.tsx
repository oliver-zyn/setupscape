"use client";

import { useId } from "react";
import type { PublicProduct } from "@/lib/catalog/api";
import {
  KEYBOARD_FORMAT_LABELS,
  KEYBOARD_FORMATS,
  keyboardFormatOfSpecs,
  type KeyboardFormat,
} from "@/lib/models/keyboard-layouts";
import { useSceneStore } from "@/store/SceneStoreProvider";
import styles from "./picker.module.css";

interface FormatOption {
  value: string;
  label: string;
  /** O que vai para a cena; `null` tira o campo ("Auto"). */
  formato: KeyboardFormat | null;
}

const FORMAT_OPTIONS: readonly FormatOption[] = KEYBOARD_FORMATS.map((formato) => ({
  value: formato,
  label: KEYBOARD_FORMAT_LABELS[formato],
  formato,
}));

interface KeyboardFormatPickerProps {
  /** O formato escolhido na cena; sem ele, "Auto". */
  formato: KeyboardFormat | undefined;
  /** O teclado da cena, se já carregado: dá o formato inferido do "Auto". */
  product: PublicProduct | undefined;
}

/**
 * "Auto: <formato que o catálogo inferiu>". Sem formato inferido, a peça é
 * desenhada como completa, e o rótulo diz isso; enquanto a peça não chega,
 * só "Auto".
 */
export function autoFormatLabel(product: PublicProduct | undefined): string {
  if (!product) return "Auto";
  const inferred = keyboardFormatOfSpecs(product.specs) ?? "full";
  return `Auto: ${inferred === "full" ? "completo" : KEYBOARD_FORMAT_LABELS[inferred]}`;
}

/** A dica do "Auto" quando o catálogo não sabe o formato da peça. */
export const UNKNOWN_FORMAT_HINT = "Formato não identificado, escolha se for compacto.";

/**
 * Dica abaixo das opções quando o catálogo não inferiu o formato (o "Auto"
 * desenha o completo); com o formato conhecido ou a peça ainda carregando,
 * nenhuma.
 */
export function autoFormatHint(product: PublicProduct | undefined): string | null {
  return product && keyboardFormatOfSpecs(product.specs) === null ? UNKNOWN_FORMAT_HINT : null;
}

/**
 * O formato do teclado, para quando o catálogo errou ou não soube: muda o
 * modelo 3D, a largura e o lugar do mouse. Rádios nativos com o mesmo nome:
 * as setas passam de um para o outro. A dica do formato desconhecido fica em
 * texto visível e é a descrição do "Auto".
 */
export function KeyboardFormatPicker({ formato, product }: KeyboardFormatPickerProps) {
  const name = useId();
  const legendId = useId();
  const hintId = useId();
  const hint = autoFormatHint(product);
  const setKeyboardFormat = useSceneStore((state) => state.setKeyboardFormat);
  const options: readonly FormatOption[] = [
    { value: "auto", label: autoFormatLabel(product), formato: null },
    ...FORMAT_OPTIONS,
  ];
  return (
    <fieldset role="radiogroup" aria-labelledby={legendId} className={styles.picker}>
      <legend id={legendId} className={styles.legend}>
        Formato do teclado
      </legend>
      <div className={styles.options}>
        {options.map((option) => (
          <label key={option.value} className={styles.choice}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.formato === (formato ?? null)}
              aria-describedby={hint !== null && option.formato === null ? hintId : undefined}
              onChange={() => setKeyboardFormat(option.formato)}
            />
            {option.label}
          </label>
        ))}
      </div>
      {hint !== null && (
        <p id={hintId} className={styles.reason}>
          {hint}
        </p>
      )}
    </fieldset>
  );
}
