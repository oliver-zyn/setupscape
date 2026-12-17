"use client";

import {
  CASE_SIDE_LABELS,
  CASE_SIDES,
  CASE_SIZE_LABELS,
  CASE_SIZES,
  CASE_STYLE_LABELS,
  CASE_STYLES,
  caseHasSideChoice,
} from "@/lib/pieces/options";
import type { ItemOf } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { OptionPicker } from "./OptionPicker";

const SIZE_OPTIONS = CASE_SIZES.map((value) => ({ value, label: CASE_SIZE_LABELS[value] }));
const STYLE_OPTIONS = CASE_STYLES.map((value) => ({ value, label: CASE_STYLE_LABELS[value] }));
const SIDE_OPTIONS = CASE_SIDES.map((value) => ({ value, label: CASE_SIDE_LABELS[value] }));

/**
 * O formato do gabinete: o tamanho; na torre média, o estilo da frente; e a
 * lateral (de vidro ou fechada) onde há escolha. As ventoinhas ficam no
 * cartão delas, no interior (`PcInterior`).
 */
export function CaseOptions({ item }: { item: ItemOf<"pc"> }) {
  const setCaseSize = useSceneStore((state) => state.setCaseSize);
  const setCaseStyle = useSceneStore((state) => state.setCaseStyle);
  const setCaseSide = useSceneStore((state) => state.setCaseSide);
  return (
    <>
      <OptionPicker
        legend="Tamanho"
        spokenSuffix="do gabinete"
        options={SIZE_OPTIONS}
        value={item.tamanho}
        onChange={setCaseSize}
      />
      {item.tamanho === "medio" && (
        <OptionPicker
          legend="Estilo"
          spokenSuffix="do gabinete"
          options={STYLE_OPTIONS}
          value={item.estilo ?? "classico"}
          onChange={setCaseStyle}
        />
      )}
      {caseHasSideChoice(item) && (
        <OptionPicker
          legend="Lateral"
          spokenSuffix="do gabinete"
          options={SIDE_OPTIONS}
          value={item.lateral ?? "vidro"}
          onChange={setCaseSide}
        />
      )}
    </>
  );
}
