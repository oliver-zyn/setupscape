"use client";

import { useId, type ReactNode, type Ref } from "react";
import { Button } from "@/components/ui/Button";
import type { PublicProduct } from "@/lib/catalog/api";
import { CATEGORIES, type CategoryId } from "@/lib/catalog/categories";
import { categoryName } from "@/lib/panel/categories";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ItemSummary, type SummarySize } from "./ItemSummary";
import panel from "./panel.module.css";
import { usePartPicker } from "./PartPicker";
import type { PickerKey } from "./picker-keys";
import { ProductSearch } from "./ProductSearch";

interface ChoiceCardProps {
  /** O que o cartão escolhe: dá o título, o nome nos botões e a busca. */
  categoria: CategoryId;
  /** Qual seletor é o deste cartão (a linha de um grupo vazio abre o primeiro). */
  pickerKey: PickerKey;
  /** Título no lugar do nome da categoria ("Monitor 2"). */
  title?: string;
  /** Título só para leitores de tela, quando o grupo já tem o mesmo nome. */
  hideLabel?: boolean;
  /** A peça principal do grupo tem o nome grande; as de dentro do PC, o da lista. */
  size?: SummarySize;
  /** A peça escolhida, se houver. */
  produtoId: string | undefined;
  productsLoading: boolean;
  /** Texto do cartão sem peça. */
  emptyText?: string;
  /**
   * A peça escolhida no seletor; sem ele, `chooseProduct` do store. Um
   * `SceneEditError` lançado aqui aparece no seletor, que fica aberto.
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
  /** Ajustes da peça escolhida (formato, orientação, cor). */
  children?: ReactNode;
}

/**
 * Um lugar de peça única no detalhe do grupo: título, resumo, escolher ou
 * trocar (que abre o seletor na coluna ao lado), remover e os ajustes. O
 * cartão continua à mostra com o seletor aberto.
 */
export function ChoiceCard({
  categoria,
  pickerKey,
  title = CATEGORIES[categoria].label,
  hideLabel = false,
  size = "lead",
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
  const { open, triggerRef, fieldRef, controls, zone, toggle, close, closeOnEscape, focusAfterChange, portal } =
    usePartPicker(pickerKey);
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
      <h3 id={headingId} className={hideLabel ? "visually-hidden" : panel.cardTitle}>
        {title}
      </h3>
      {produtoId === undefined ? (
        <p className={panel.muted}>{emptyText}</p>
      ) : (
        <ItemSummary product={product} loading={productsLoading} size={size} />
      )}
      {cardNotice && (
        <p id={cardNoticeId} className={panel.notice}>
          {cardNotice}
        </p>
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
          {action}
          <span className="visually-hidden"> {name}</span>
        </Button>
        {produtoId !== undefined && (
          <Button
            variant="ghost"
            aria-describedby={removeNotice ? noticeId : undefined}
            onClick={remove}
          >
            {removeLabel ?? (
              <>
                Remover
                <span className="visually-hidden"> {name}</span>
              </>
            )}
          </Button>
        )}
      </div>
      {produtoId !== undefined && removeNotice && (
        <p id={noticeId} className={panel.notice}>
          {removeNotice}
        </p>
      )}
      {children}
      {portal(
        <ProductSearch
          title={`${action} ${name}`}
          zone={zone}
          categories={[categoria]}
          initialCategory={categoria}
          chosenIds={produtoId === undefined ? undefined : new Set([produtoId])}
          fieldRef={fieldRef}
          onChoose={onChoose ?? chooseProduct}
          onClose={close}
        />,
      )}
    </section>
  );
}
