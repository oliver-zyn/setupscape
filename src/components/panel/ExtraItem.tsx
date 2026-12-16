"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { defaultItemColor, ITEM_SWATCHES } from "@/lib/panel/colors";
import { editErrorMessage } from "@/lib/panel/errors";
import { extraHiddenNotice } from "@/lib/panel/extras";
import { describeExtra } from "@/lib/pieces/describe";
import { EXTRA_TYPE_INFO, extraVariantOf, hasVariants } from "@/lib/pieces/options";
import type { ExtraOutcome } from "@/lib/scene/assembly";
import { extraItems, extraSurface } from "@/lib/scene/edit";
import { extraPlaceOptions, extraVariantFit, hasPlaceChoice, type ExtraPlaceOption } from "@/lib/scene/extra-fit";
import type { SceneSurface } from "@/lib/scene/slots";
import { isMeasure } from "@/lib/ui/measure";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import { ExtraPlacePicker } from "./ExtraPlacePicker";
import { ItemSummary } from "./ItemSummary";
import { useModelManifest } from "./manifest-context";
import { OptionPicker } from "./OptionPicker";
import panel from "./panel.module.css";
import { useFitScene } from "./useFitScene";

interface ExtraItemProps {
  /** A posição do extra na lista de extras da cena. */
  index: number;
  /** Onde a cena montada pôs o extra, ou por que ele não aparece. */
  outcome: ExtraOutcome | undefined;
  onRemove: (index: number) => void;
}

/**
 * Um extra da cena: o nome, a variante (quando o tipo tem), "Onde fica", cor
 * e remover. Se o extra deixou de caber, ele continua na lista e um aviso
 * (região de status) diz por quê.
 */
export function ExtraItem({ index, outcome, onRemove }: ExtraItemProps) {
  const item = useSceneStore((state) => extraItems(state.scene)[index]);
  const setExtraColor = useSceneStore((state) => state.setExtraColor);
  const setExtraSurface = useSceneStore((state) => state.setExtraSurface);
  const setExtraVariant = useSceneStore((state) => state.setExtraVariant);
  const options = usePlaceOptions(index);
  const variantBlocks = useVariantBlocks(index);
  const manifest = useModelManifest();
  const [error, setError] = useState<string | null>(null);
  if (!item) return null;
  const info = EXTRA_TYPE_INFO[item.tipo];
  const text = describeExtra(item);
  const name = text.name;
  const hidden = outcome?.blocker
    ? extraHiddenNotice(name, outcome.superficie, outcome.blocker, hasPlaceChoice(item))
    : null;

  function move(superficie: SceneSurface) {
    try {
      setExtraSurface(index, superficie, manifest);
      setError(null);
    } catch (caught) {
      setError(editErrorMessage(caught));
    }
  }

  function changeVariant(variante: string) {
    try {
      setExtraVariant(index, variante, manifest);
      setError(null);
    } catch (caught) {
      setError(editErrorMessage(caught));
    }
  }

  return (
    <div className={panel.itemBox}>
      <p className={panel.tag}>{info.label}</p>
      <ItemSummary text={text} size="ui" />
      {hasVariants(item.tipo) && (
        <OptionPicker
          legend={info.variantLabel ?? "Estilo"}
          spokenSuffix={`de ${name}`}
          options={info.variants.map((variant) => ({
            value: variant.id,
            label: variant.label,
            measure: isMeasure(variant.label),
            blocked: variantBlocks[variant.id] ?? null,
          }))}
          value={extraVariantOf(item.tipo, item.variante).id}
          onChange={changeVariant}
        />
      )}
      {options.length > 1 && (
        <ExtraPlacePicker options={options} value={extraSurface(item)} spokenSuffix={`de ${name}`} onChange={move} />
      )}
      {error && (
        <p className={panel.error} role="alert">
          {error}
        </p>
      )}
      <p role="status" className={hidden ? panel.notice : undefined}>
        {hidden}
      </p>
      <ColorPicker
        legend={
          <>
            Cor<span className="visually-hidden"> de {name}</span>
          </>
        }
        value={item.cor ?? null}
        original={defaultItemColor(item)}
        swatches={ITEM_SWATCHES}
        onChange={(cor) => setExtraColor(index, cor)}
        onReset={() => setExtraColor(index, null)}
      />
      <div className={panel.actions}>
        <Button variant="ghost" onClick={() => onRemove(index)}>
          Remover
          <span className="visually-hidden"> {name}</span>
        </Button>
      </div>
    </div>
  );
}

/**
 * As superfícies do extra (a regra do tipo e da variante), com o motivo das
 * que não cabem. Só refaz quando a forma da cena muda (`useFitScene`). Extra
 * de uma superfície só não tem o que escolher (o aviso de "não cabe" vem do
 * `outcome`): nada a simular.
 */
function usePlaceOptions(index: number): ExtraPlaceOption[] {
  const scene = useFitScene();
  const manifest = useModelManifest();
  return useMemo(() => {
    const item = extraItems(scene)[index];
    if (!item || !hasPlaceChoice(item)) return [];
    return extraPlaceOptions(scene, index, manifest);
  }, [scene, manifest, index]);
}

/**
 * As variantes que o extra não pode ter, com o motivo: nenhuma superfície da
 * regra dela cabe (`extraVariantFit`). Também só refaz quando a forma da cena
 * muda.
 */
function useVariantBlocks(index: number): Readonly<Record<string, string>> {
  const scene = useFitScene();
  const manifest = useModelManifest();
  return useMemo(() => {
    const item = extraItems(scene)[index];
    if (!item || !hasVariants(item.tipo)) return {};
    const blocks: Record<string, string> = {};
    for (const variant of EXTRA_TYPE_INFO[item.tipo].variants) {
      const fit = extraVariantFit(scene, index, variant.id, manifest);
      if (fit.blocked !== null) blocks[variant.id] = fit.blocked;
    }
    return blocks;
  }, [scene, manifest, index]);
}
