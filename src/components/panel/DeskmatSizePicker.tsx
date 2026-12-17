"use client";

import { DESKMAT_SIZES, deskmatSizeLabel, type DeskmatSize } from "@/lib/pieces/options";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { OptionPicker } from "./OptionPicker";

const SIZE_OPTIONS = DESKMAT_SIZES.map((value) => ({ value, label: deskmatSizeLabel(value), measure: true }));

/**
 * O tamanho do tapete, do mousepad (só sob o mouse) aos desk mats (sob o
 * teclado e o mouse). Trocar o tamanho mantém a cor e o desenho.
 */
export function DeskmatSizePicker({ tamanho }: { tamanho: DeskmatSize }) {
  const setDeskmatSize = useSceneStore((state) => state.setDeskmatSize);
  return (
    <OptionPicker legend="Tamanho do tapete" options={SIZE_OPTIONS} value={tamanho} onChange={setDeskmatSize} />
  );
}
