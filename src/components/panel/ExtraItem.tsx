"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { CATEGORIES } from "@/lib/catalog/categories";
import { displayName } from "@/lib/catalog/display";
import { ITEM_SWATCHES, originalItemColor } from "@/lib/panel/colors";
import { editErrorMessage } from "@/lib/panel/errors";
import { extraHiddenNotice } from "@/lib/panel/extras";
import type { ExtraOutcome } from "@/lib/scene/assembly";
import { extraSurfaceOf, isExtraCategory } from "@/lib/scene/edit";
import { extraPlaceOptions, hasPlaceChoice, type ExtraPlaceOption } from "@/lib/scene/extra-fit";
import type { SceneSurface } from "@/lib/scene/slots";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import { ExtraPlacePicker } from "./ExtraPlacePicker";
import { ItemSummary } from "./ItemSummary";
import { useModelManifest } from "./manifest-context";
import panel from "./panel.module.css";
import { useFitScene } from "./useFitScene";

interface ExtraItemProps {
  produtoId: string;
  productsLoading: boolean;
  /** Onde a cena montada pôs o extra, ou por que ele não aparece. */
  outcome: ExtraOutcome | undefined;
  onRemove: (produtoId: string) => void;
}

/**
 * Um extra da cena: resumo, "Onde fica", cor e remover. Se o extra deixou de
 * caber, ele continua na lista e um aviso (região de status) diz por quê.
 */
export function ExtraItem({ produtoId, productsLoading, outcome, onRemove }: ExtraItemProps) {
  const item = useSceneStore((state) =>
    state.scene.itens.find((entry) => entry.slot === "extra" && entry.produto_id === produtoId),
  );
  const product = useSceneStore((state) => state.products.get(produtoId));
  const setExtraColor = useSceneStore((state) => state.setExtraColor);
  const setExtraSurface = useSceneStore((state) => state.setExtraSurface);
  const options = usePlaceOptions(produtoId);
  const manifest = useModelManifest();
  const [error, setError] = useState<string | null>(null);
  if (item?.slot !== "extra") return null;
  const name = product ? displayName(product) : "extra";
  const surface =
    product && isExtraCategory(product.categoria)
      ? extraSurfaceOf(product.categoria, item.superficie, product.modelo_3d_id)
      : null;
  const canMove = product !== undefined && hasPlaceChoice(product);
  const hidden = outcome?.blocker ? extraHiddenNotice(name, outcome.superficie, outcome.blocker, canMove) : null;

  function move(superficie: SceneSurface) {
    try {
      setExtraSurface(produtoId, superficie, manifest);
      setError(null);
    } catch (caught) {
      setError(editErrorMessage(caught));
    }
  }

  return (
    <div className={panel.itemBox}>
      {product && <p className={panel.tag}>{CATEGORIES[product.categoria].label}</p>}
      <ItemSummary product={product} loading={productsLoading} size="ui" />
      {options.length > 1 && (
        <ExtraPlacePicker options={options} value={surface} spokenSuffix={`de ${name}`} onChange={move} />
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
            Cor
            {product && <span className="visually-hidden"> de {name}</span>}
          </>
        }
        value={item.cor ?? null}
        original={originalItemColor(product)}
        swatches={ITEM_SWATCHES}
        onChange={(cor) => setExtraColor(produtoId, cor)}
        onReset={() => setExtraColor(produtoId, null)}
      />
      <div className={panel.actions}>
        <Button variant="ghost" onClick={() => onRemove(produtoId)}>
          Remover
          <span className="visually-hidden"> {name}</span>
        </Button>
      </div>
    </div>
  );
}

/**
 * As superfícies do extra (a regra do modelo ou da categoria), com o motivo
 * das que não cabem, com as peças do cache. Só refaz quando a forma da cena
 * muda (`useFitScene`). Peça de uma superfície só não tem o que escolher (o
 * aviso de "não cabe" vem do `outcome`): nada a simular.
 */
function usePlaceOptions(produtoId: string): ExtraPlaceOption[] {
  const scene = useFitScene();
  const products = useSceneStore((state) => state.products);
  const manifest = useModelManifest();
  return useMemo(() => {
    const product = products.get(produtoId);
    if (!product || !hasPlaceChoice(product)) return [];
    return extraPlaceOptions(scene, product, (id) => products.get(id), manifest);
  }, [scene, products, manifest, produtoId]);
}
