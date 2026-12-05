"use client";

import { useId } from "react";
import { Button } from "@/components/ui/Button";
import type { CategoryId } from "@/lib/catalog/categories";
import { searchCategoriesForSlot } from "@/lib/panel/categories";
import { extraReplacementNotice, firstFreeExtraCategory, sceneExtras } from "@/lib/panel/extras";
import { isExtraCategory } from "@/lib/scene/edit";
import { SLOTS } from "@/lib/scene/slots";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ExtraItem } from "./ExtraItem";
import panel from "./panel.module.css";
import { usePartPicker } from "./PartPicker";
import { ProductSearch } from "./ProductSearch";

const EXTRA_CATEGORIES = searchCategoriesForSlot("extra").filter(isExtraCategory);

interface ExtrasCardProps {
  productsLoading: boolean;
}

/** Os extras da cena (cada um com cor e remover) e o seletor para adicionar. */
export function ExtrasCard({ productsLoading }: ExtrasCardProps) {
  const headingId = useId();
  const scene = useSceneStore((state) => state.scene);
  const products = useSceneStore((state) => state.products);
  const chooseProduct = useSceneStore((state) => state.chooseProduct);
  const removeExtra = useSceneStore((state) => state.removeExtra);
  const { open, triggerRef, fieldRef, controls, zone, toggle, close, closeOnEscape, focusAfterChange, portal } =
    usePartPicker("extras");
  const extras = sceneExtras(scene, products);
  const initialCategory = firstFreeExtraCategory(EXTRA_CATEGORIES, extras);

  function remove(produtoId: string) {
    removeExtra(produtoId);
    // O foco vai para "Adicionar extra".
    focusAfterChange();
  }

  function noticeFor(categoria: CategoryId): string | null {
    return isExtraCategory(categoria) ? extraReplacementNotice(categoria, extras) : null;
  }

  return (
    <section className={panel.card} aria-labelledby={headingId}>
      {/* O grupo já se chama "Extras": o título do cartão fica para leitores de tela. */}
      <h3 id={headingId} className="visually-hidden">
        Extras
      </h3>
      <p className={panel.muted}>
        Até {SLOTS.extra.maxItems}: um na mesa, um no chão e um na parede.
      </p>
      {extras.length === 0 ? (
        <p className={panel.muted}>Nenhum extra escolhido.</p>
      ) : (
        <ul className={panel.itemList}>
          {extras.map((extra) => (
            <li key={extra.produtoId}>
              <ExtraItem
                produtoId={extra.produtoId}
                productsLoading={productsLoading}
                onRemove={remove}
              />
            </li>
          ))}
        </ul>
      )}
      <div className={panel.actions}>
        <Button
          ref={triggerRef}
          variant="secondary"
          aria-expanded={open}
          aria-controls={open ? controls : undefined}
          onClick={toggle}
          onKeyDown={closeOnEscape}
        >
          Adicionar extra
        </Button>
      </div>
      {initialCategory &&
        portal(
          <ProductSearch
            title="Adicionar extra"
            zone={zone}
            categories={EXTRA_CATEGORIES}
            initialCategory={initialCategory}
            chosenIds={new Set(extras.map((extra) => extra.produtoId))}
            fieldRef={fieldRef}
            noticeFor={noticeFor}
            onChoose={chooseProduct}
            onClose={close}
          />,
        )}
    </section>
  );
}
