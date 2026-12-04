"use client";

import { useId, type ReactNode } from "react";
import { CATEGORIES, type CategoryId } from "@/lib/catalog/categories";
import { categoryName } from "@/lib/panel/categories";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ItemSummary } from "./ItemSummary";
import panel from "./panel.module.css";
import { ProductSearch } from "./ProductSearch";
import { useSearchToggle } from "./useSearchToggle";

interface ChoiceCardProps {
  /** O que o cartão escolhe: dá o título, o nome nos botões e a busca. */
  categoria: CategoryId;
  /** Título só para leitores de tela, quando o grupo já tem o mesmo nome. */
  hideLabel?: boolean;
  /** A peça escolhida, se houver. */
  produtoId: string | undefined;
  productsLoading: boolean;
  /** Texto do cartão sem peça. */
  emptyText?: string;
  onRemove: () => void;
  /** Aviso ao lado de "Remover", ligado ao botão. */
  removeNotice?: string | null;
  /** Ajustes da peça escolhida (cor, quantidade), com a busca fechada. */
  children?: ReactNode;
}

/** Um lugar de peça única: título, resumo e escolher, trocar e remover. */
export function ChoiceCard({
  categoria,
  hideLabel = false,
  produtoId,
  productsLoading,
  emptyText = "Nenhuma peça escolhida.",
  onRemove,
  removeNotice = null,
  children,
}: ChoiceCardProps) {
  const headingId = useId();
  const noticeId = useId();
  const product = useSceneStore((state) =>
    produtoId === undefined ? undefined : state.products.get(produtoId),
  );
  const chooseProduct = useSceneStore((state) => state.chooseProduct);
  const { open, triggerRef, fieldRef, openSearch, closeSearch, focusAfterChange } =
    useSearchToggle();
  const name = categoryName(categoria);
  const action = produtoId === undefined ? "Escolher" : "Trocar";

  function remove() {
    onRemove();
    // O mesmo botão vira "Escolher": o foco fica no cartão.
    focusAfterChange();
  }

  return (
    <section className={panel.card} aria-labelledby={headingId}>
      <h3 id={headingId} className={hideLabel ? panel.visuallyHidden : panel.cardTitle}>
        {CATEGORIES[categoria].label}
      </h3>
      {produtoId === undefined ? (
        <p className={panel.muted}>{emptyText}</p>
      ) : (
        <ItemSummary product={product} loading={productsLoading} />
      )}
      {open ? (
        <ProductSearch
          title={`${action} ${name}`}
          categories={[categoria]}
          initialCategory={categoria}
          chosenIds={produtoId === undefined ? undefined : new Set([produtoId])}
          fieldRef={fieldRef}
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
            {produtoId !== undefined && (
              <button
                type="button"
                className={panel.secondaryButton}
                aria-describedby={removeNotice ? noticeId : undefined}
                onClick={remove}
              >
                Remover
                <span className={panel.visuallyHidden}> {name}</span>
              </button>
            )}
          </div>
          {produtoId !== undefined && removeNotice && (
            <p id={noticeId} className={panel.notice}>
              {removeNotice}
            </p>
          )}
          {children}
        </>
      )}
    </section>
  );
}
