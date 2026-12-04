"use client";

import { useId } from "react";
import type { PublicProduct } from "@/lib/catalog/api";
import { CATEGORIES } from "@/lib/catalog/categories";
import { searchCategoriesForSlot } from "@/lib/panel/categories";
import { ITEM_SWATCHES, originalItemColor } from "@/lib/panel/colors";
import type { MainSlotId } from "@/lib/scene/edit";
import type { SceneItem } from "@/lib/scene/schema";
import { SLOTS } from "@/lib/scene/slots";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import { ItemSummary } from "./ItemSummary";
import { MonitorQuantityPicker } from "./MonitorQuantityPicker";
import panel from "./panel.module.css";
import { ProductSearch } from "./ProductSearch";
import { useSearchToggle } from "./useSearchToggle";

interface SlotCardProps {
  slot: MainSlotId;
  /** Título do grupo: se o cartão teria o mesmo título, ele fica só para leitores de tela. */
  groupLabel: string;
  /** As peças da cena ainda estão chegando do catálogo. */
  productsLoading: boolean;
}

const NO_IDS: ReadonlySet<string> = new Set();

/** Um slot de item único: a peça atual com trocar e remover, ou escolher. */
export function SlotCard({ slot, groupLabel, productsLoading }: SlotCardProps) {
  const headingId = useId();
  const item = useSceneStore((state) => state.scene.itens.find((entry) => entry.slot === slot));
  const product = useSceneStore((state) => (item ? state.products.get(item.produto_id) : undefined));
  const chooseProduct = useSceneStore((state) => state.chooseProduct);
  const removeSlotItem = useSceneStore((state) => state.removeSlotItem);
  const { open, triggerRef, openSearch, closeSearch } = useSearchToggle();
  const categories = searchCategoriesForSlot(slot);
  const [firstCategory] = categories;
  // O nome da categoria ("Gabinete" no slot do PC) diz o que se escolhe aqui.
  const label = firstCategory ? CATEGORIES[firstCategory].label : SLOTS[slot].label;
  const name = label.toLowerCase();
  const action = item ? "Trocar" : "Escolher";

  function remove() {
    removeSlotItem(slot);
    // O mesmo botão vira "Escolher": o foco fica no cartão.
    triggerRef.current?.focus();
  }

  return (
    <section className={panel.card} aria-labelledby={headingId}>
      <h3
        id={headingId}
        className={label === groupLabel ? panel.visuallyHidden : panel.cardTitle}
      >
        {label}
      </h3>
      {item ? (
        <ItemSummary product={product} loading={productsLoading} />
      ) : (
        <p className={panel.muted}>Nenhum item escolhido.</p>
      )}
      {open && firstCategory ? (
        <ProductSearch
          title={`${action} ${name}`}
          categories={categories}
          initialCategory={firstCategory}
          chosenIds={item ? new Set([item.produto_id]) : NO_IDS}
          onChoose={chooseProduct}
          onClose={closeSearch}
        />
      ) : (
        <>
          <div className={panel.actions}>
            <button ref={triggerRef} type="button" className={panel.button} onClick={openSearch}>
              {action}
              <span className={panel.visuallyHidden}> {name}</span>
            </button>
            {item && (
              <button type="button" className={panel.secondaryButton} onClick={remove}>
                Remover
                <span className={panel.visuallyHidden}> {name}</span>
              </button>
            )}
          </div>
          {item && <SlotOptions item={item} product={product} name={name} />}
        </>
      )}
    </section>
  );
}

interface SlotOptionsProps {
  item: SceneItem;
  product: PublicProduct | undefined;
  /** Nome do item em minúsculas, para a legenda da cor. */
  name: string;
}

/** Ajustes do item: quantidade no monitor, cor nos que aceitam. */
function SlotOptions({ item, product, name }: SlotOptionsProps) {
  const setMonitorQuantity = useSceneStore((state) => state.setMonitorQuantity);
  const setSlotColor = useSceneStore((state) => state.setSlotColor);

  switch (item.slot) {
    case "monitor":
      return <MonitorQuantityPicker value={item.quantidade} onChange={setMonitorQuantity} />;
    case "teclado":
    case "mouse":
    case "cadeira": {
      const { slot } = item;
      return (
        <ColorPicker
          legend={`Cor ${slot === "cadeira" ? "da" : "do"} ${name}`}
          value={item.cor ?? null}
          original={originalItemColor(product)}
          swatches={ITEM_SWATCHES}
          onChange={(cor) => setSlotColor(slot, cor)}
          onReset={() => setSlotColor(slot, null)}
        />
      );
    }
    case "pc":
      // T20: o painel de configuração do PC (processador, placa de vídeo,
      // memória, armazenamento, fonte e cor do gabinete) entra aqui.
      return null;
    case "extra":
      return null;
  }
}
