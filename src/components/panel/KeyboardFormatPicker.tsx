"use client";

import { KEYBOARD_FORMAT_LABELS, KEYBOARD_FORMATS, type KeyboardFormat } from "@/lib/models/keyboard-layouts";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { OptionPicker } from "./OptionPicker";

const FORMAT_OPTIONS = KEYBOARD_FORMATS.map((value) => ({ value, label: KEYBOARD_FORMAT_LABELS[value] }));

/**
 * O formato do teclado (60%, 65%, 75%, TKL, 96% ou completo): muda o modelo
 * 3D, a largura e o lugar do mouse.
 */
export function KeyboardFormatPicker({ formato }: { formato: KeyboardFormat }) {
  const setKeyboardFormat = useSceneStore((state) => state.setKeyboardFormat);
  return (
    <OptionPicker
      legend="Formato do teclado"
      options={FORMAT_OPTIONS}
      value={formato}
      onChange={setKeyboardFormat}
    />
  );
}
