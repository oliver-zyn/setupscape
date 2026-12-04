"use client";

import { useEffect, useId, useState, type KeyboardEvent, type RefObject } from "react";
import { Button } from "@/components/ui/Button";
import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { MAX_SEARCH_TEXT_LENGTH } from "@/lib/catalog/repository";
import { categoryName } from "@/lib/panel/categories";
import { editErrorMessage } from "@/lib/panel/errors";
import { CategoryTabs, categoryTabId } from "./CategoryTabs";
import panel from "./panel.module.css";
import styles from "./ProductSearch.module.css";
import { SearchResults } from "./SearchResults";
import { useCatalogSearch } from "./useCatalogSearch";

interface ProductSearchProps {
  /** Título da busca, ex.: "Trocar monitor". */
  title: string;
  /** Uma aba por categoria quando há mais de uma. */
  categories: readonly CategoryId[];
  initialCategory: CategoryId;
  /** Peças que já estão no lugar; sem elas, nenhum resultado fica como "atual". */
  chosenIds?: ReadonlySet<string>;
  /** Campo de texto, de `useSearchToggle`: recebe o foco ao abrir e depois de remover. */
  fieldRef: RefObject<HTMLInputElement | null>;
  /** Aviso da categoria ativa, mostrado acima da lista. */
  noticeFor?: (categoria: CategoryId) => string | null;
  /** Ação do store; `SceneEditError` vira mensagem aqui. */
  onChoose: (product: PublicProduct) => void;
  onClose: () => void;
}

const NO_IDS: ReadonlySet<string> = new Set();

/**
 * Busca de peças no lugar dos botões do cartão. Abre com o foco no campo;
 * Esc limpa o texto e, com o campo vazio, fecha.
 */
export function ProductSearch({
  title,
  categories,
  initialCategory,
  chosenIds = NO_IDS,
  fieldRef,
  noticeFor,
  onChoose,
  onClose,
}: ProductSearchProps) {
  const id = useId();
  const [categoria, setCategoria] = useState(initialCategory);
  const [texto, setTexto] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const search = useCatalogSearch(categoria, texto);
  const hasTabs = categories.length > 1;
  const notice = noticeFor?.(categoria) ?? null;
  const ids = { title: `${id}-titulo`, panel: `${id}-painel`, input: `${id}-campo`, notice: `${id}-aviso` };

  useEffect(() => {
    fieldRef.current?.focus();
  }, [fieldRef]);

  function choose(product: PublicProduct) {
    try {
      onChoose(product);
    } catch (error) {
      setEditError(editErrorMessage(error));
      return;
    }
    onClose();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    if (event.target === fieldRef.current && texto !== "") {
      setTexto("");
    } else {
      onClose();
    }
  }

  function changeCategory(next: CategoryId) {
    setCategoria(next);
    setEditError(null);
  }

  return (
    <section className={styles.search} aria-labelledby={ids.title} onKeyDown={handleKeyDown}>
      <div className={styles.header}>
        <h4 id={ids.title} className={styles.title}>
          {title}
        </h4>
        <Button variant="ghost" size="compact" onClick={onClose}>
          Cancelar
        </Button>
      </div>
      {hasTabs && (
        <CategoryTabs
          categories={categories}
          value={categoria}
          idPrefix={id}
          panelId={ids.panel}
          onChange={changeCategory}
        />
      )}
      <div
        id={ids.panel}
        className={styles.body}
        role={hasTabs ? "tabpanel" : undefined}
        aria-labelledby={hasTabs ? categoryTabId(id, categoria) : undefined}
      >
        <label htmlFor={ids.input} className={styles.label}>
          Buscar {categoryName(categoria)}
        </label>
        <input
          ref={fieldRef}
          id={ids.input}
          type="search"
          className={styles.input}
          value={texto}
          maxLength={MAX_SEARCH_TEXT_LENGTH}
          placeholder="Nome ou marca"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setTexto(event.target.value)}
        />
        {notice && (
          <p id={ids.notice} className={panel.notice}>
            {notice}
          </p>
        )}
        {editError && (
          <p className={panel.error} role="alert">
            {editError}
          </p>
        )}
        <SearchResults
          search={search}
          chosenIds={chosenIds}
          describedBy={notice ? ids.notice : undefined}
          onChoose={choose}
        />
      </div>
    </section>
  );
}
