"use client";

import {
  CASE_FAN_COUNTS,
  CASE_SIDE_LABELS,
  CASE_SIDES,
  CASE_SIZE_LABELS,
  CASE_SIZES,
  CASE_STYLE_LABELS,
  CASE_STYLES,
  caseHasFans,
  caseHasSideChoice,
  DEFAULT_CASE_FANS,
} from "@/lib/pieces/options";
import type { ItemOf } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { OptionPicker } from "./OptionPicker";

const SIZE_OPTIONS = CASE_SIZES.map((value) => ({ value, label: CASE_SIZE_LABELS[value] }));
const STYLE_OPTIONS = CASE_STYLES.map((value) => ({ value, label: CASE_STYLE_LABELS[value] }));
const SIDE_OPTIONS = CASE_SIDES.map((value) => ({ value, label: CASE_SIDE_LABELS[value] }));
const FAN_OPTIONS = CASE_FAN_COUNTS.map((value) => ({ value, label: String(value), measure: true }));

/**
 * O formato do gabinete: o tamanho; na torre média, o estilo da frente; a
 * lateral (de vidro ou fechada) onde há escolha; e quantas ventoinhas
 * aparecem na frente, nos gabinetes que as mostram.
 */
export function CaseOptions({ item }: { item: ItemOf<"pc"> }) {
  const setCaseSize = useSceneStore((state) => state.setCaseSize);
  const setCaseStyle = useSceneStore((state) => state.setCaseStyle);
  const setCaseSide = useSceneStore((state) => state.setCaseSide);
  const setCaseFans = useSceneStore((state) => state.setCaseFans);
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
      {caseHasFans(item) && (
        <OptionPicker
          legend="Ventoinhas na frente"
          spokenSuffix="do gabinete"
          options={FAN_OPTIONS}
          value={item.ventoinhas ?? DEFAULT_CASE_FANS}
          onChange={setCaseFans}
        />
      )}
    </>
  );
}
