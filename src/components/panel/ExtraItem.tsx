"use client";

import { Button } from "@/components/ui/Button";
import { CATEGORIES } from "@/lib/catalog/categories";
import { displayName } from "@/lib/catalog/display";
import { ITEM_SWATCHES, originalItemColor } from "@/lib/panel/colors";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import { ItemSummary } from "./ItemSummary";
import panel from "./panel.module.css";

interface ExtraItemProps {
  produtoId: string;
  productsLoading: boolean;
  onRemove: (produtoId: string) => void;
}

/** Um extra da cena: resumo, cor e remover. */
export function ExtraItem({ produtoId, productsLoading, onRemove }: ExtraItemProps) {
  const item = useSceneStore((state) =>
    state.scene.itens.find((entry) => entry.slot === "extra" && entry.produto_id === produtoId),
  );
  const product = useSceneStore((state) => state.products.get(produtoId));
  const setExtraColor = useSceneStore((state) => state.setExtraColor);
  if (item?.slot !== "extra") return null;
  const name = product ? displayName(product) : "extra";

  return (
    <div className={panel.itemBox}>
      {product && <p className={panel.tag}>{CATEGORIES[product.categoria].label}</p>}
      <ItemSummary product={product} loading={productsLoading} size="ui" />
      <ColorPicker
        legend={
          <>
            Cor
            {product && <span className={panel.visuallyHidden}> de {name}</span>}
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
          <span className={panel.visuallyHidden}> {name}</span>
        </Button>
      </div>
    </div>
  );
}
