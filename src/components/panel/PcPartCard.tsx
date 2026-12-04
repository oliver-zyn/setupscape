"use client";

import { useId } from "react";
import { CATEGORIES, type CategoryId } from "@/lib/catalog/categories";
import { categoryName } from "@/lib/panel/categories";
import type { PcPartKey } from "@/lib/scene/edit";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ItemSummary } from "./ItemSummary";
import panel from "./panel.module.css";
import { ProductSearch } from "./ProductSearch";
import { useSearchToggle } from "./useSearchToggle";

interface PcPartCardProps {
  partKey: PcPartKey;
  categoria: CategoryId;
  /** A peça no `config` do PC, se já escolhida. */
  produtoId: string | undefined;
  productsLoading: boolean;
}

const NO_IDS: ReadonlySet<string> = new Set();

/** Processador, placa de vídeo, memória ou fonte: escolher, trocar e remover. */
export function PcPartCard({ partKey, categoria, produtoId, productsLoading }: PcPartCardProps) {
  const headingId = useId();
  const product = useSceneStore((state) =>
    produtoId === undefined ? undefined : state.products.get(produtoId),
  );
  const chooseProduct = useSceneStore((state) => state.chooseProduct);
  const setPcPart = useSceneStore((state) => state.setPcPart);
  const { open, triggerRef, openSearch, closeSearch } = useSearchToggle();
  const name = categoryName(categoria);
  const action = produtoId === undefined ? "Escolher" : "Trocar";

  function remove() {
    setPcPart(partKey, null);
    // O mesmo botão vira "Escolher": o foco fica no cartão.
    triggerRef.current?.focus();
  }

  return (
    <section className={panel.card} aria-labelledby={headingId}>
      <h3 id={headingId} className={panel.cardTitle}>
        {CATEGORIES[categoria].label}
      </h3>
      {produtoId === undefined ? (
        <p className={panel.muted}>Nenhuma peça escolhida.</p>
      ) : (
        <ItemSummary product={product} loading={productsLoading} />
      )}
      {open ? (
        <ProductSearch
          title={`${action} ${name}`}
          categories={[categoria]}
          initialCategory={categoria}
          chosenIds={produtoId === undefined ? NO_IDS : new Set([produtoId])}
          onChoose={chooseProduct}
          onClose={closeSearch}
        />
      ) : (
        <div className={panel.actions}>
          <button ref={triggerRef} type="button" className={panel.button} onClick={openSearch}>
            {action}
            <span className={panel.visuallyHidden}> {name}</span>
          </button>
          {produtoId !== undefined && (
            <button type="button" className={panel.secondaryButton} onClick={remove}>
              Remover
              <span className={panel.visuallyHidden}> {name}</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
