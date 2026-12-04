"use client";

import { useId, type ReactNode, type Ref } from "react";
import type { PublicProduct } from "@/lib/catalog/api";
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
  /** Título no lugar do nome da categoria ("Monitor 2"). */
  title?: string;
  /** Título só para leitores de tela, quando o grupo já tem o mesmo nome. */
  hideLabel?: boolean;
  /** A peça escolhida, se houver. */
  produtoId: string | undefined;
  productsLoading: boolean;
  /** Texto do cartão sem peça. */
  emptyText?: string;
  /**
   * A peça escolhida na busca; sem ele, `chooseProduct` do store. Um
   * `SceneEditError` lançado aqui aparece na busca, que fica aberta.
   */
  onChoose?: (product: PublicProduct) => void;
  onRemove: () => void;
  /** Texto visível do botão de remover ("Remover segundo monitor"). */
  removeLabel?: string;
  /** Aviso ao lado de "Remover", ligado ao botão. */
  removeNotice?: string | null;
  /** Aviso sobre o cartão inteiro, abaixo do resumo e lido junto com o título. */
  cardNotice?: string | null;
  /** O cartão, para quem precisa pôr o foco nele depois de criá-lo. */
  sectionRef?: Ref<HTMLElement>;
  /** Ajustes da peça escolhida (cor, orientação), com a busca fechada. */
  children?: ReactNode;
}

/** Um lugar de peça única: título, resumo e escolher, trocar e remover. */
export function ChoiceCard({
  categoria,
  title = CATEGORIES[categoria].label,
  hideLabel = false,
  produtoId,
  productsLoading,
  emptyText = "Nenhuma peça escolhida.",
  onChoose,
  onRemove,
  removeLabel,
  removeNotice = null,
  cardNotice = null,
  sectionRef,
  children,
}: ChoiceCardProps) {
  const headingId = useId();
  const noticeId = useId();
  const cardNoticeId = useId();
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
    <section
      ref={sectionRef}
      className={panel.card}
      aria-labelledby={headingId}
      aria-describedby={cardNotice ? cardNoticeId : undefined}
    >
      <h3 id={headingId} className={hideLabel ? panel.visuallyHidden : panel.cardTitle}>
        {title}
      </h3>
      {produtoId === undefined ? (
        <p className={panel.muted}>{emptyText}</p>
      ) : (
        <ItemSummary product={product} loading={productsLoading} />
      )}
      {cardNotice && (
        <p id={cardNoticeId} className={panel.notice}>
          {cardNotice}
        </p>
      )}
      {open ? (
        <ProductSearch
          title={`${action} ${name}`}
          categories={[categoria]}
          initialCategory={categoria}
          chosenIds={produtoId === undefined ? undefined : new Set([produtoId])}
          fieldRef={fieldRef}
          onChoose={onChoose ?? chooseProduct}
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
                {removeLabel ?? (
                  <>
                    Remover
                    <span className={panel.visuallyHidden}> {name}</span>
                  </>
                )}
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
