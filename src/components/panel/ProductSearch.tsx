"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { Button } from "@/components/ui/Button";
import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { MAX_SEARCH_TEXT_LENGTH } from "@/lib/catalog/repository";
import { categoryName } from "@/lib/panel/categories";
import { editErrorMessage } from "@/lib/panel/errors";
import type { AccentZone } from "@/store/accent-zone";
import { CategoryTabs, categoryTabId } from "./CategoryTabs";
import { listTarget } from "./list-keys";
import { usePickerOpenFocus } from "./PartPicker";
import panel from "./panel.module.css";
import styles from "./ProductSearch.module.css";
import { RESULT_ATTRIBUTE, SearchResults } from "./SearchResults";
import { useCatalogSearch } from "./useCatalogSearch";

interface ProductSearchProps {
  /** Título do seletor, ex.: "Trocar monitor". Também é o nome da região. */
  title: string;
  /** A zona do grupo que abriu: foco, tinta e "Atual" acendem na cor dele. */
  zone: AccentZone;
  /** Uma aba por categoria quando há mais de uma. */
  categories: readonly CategoryId[];
  initialCategory: CategoryId;
  /** Peças que já estão no lugar; sem elas, nenhum resultado fica como "atual". */
  chosenIds?: ReadonlySet<string>;
  /** Campo de texto, de `usePartPicker`: recebe o foco ao abrir. */
  fieldRef: RefObject<HTMLInputElement | null>;
  /** Aviso da categoria ativa, mostrado acima da lista. */
  noticeFor?: (categoria: CategoryId) => string | null;
  /** Ação do store; `SceneEditError` vira mensagem aqui. */
  onChoose: (product: PublicProduct) => void;
  onClose: () => void;
}

const NO_IDS: ReadonlySet<string> = new Set();

/**
 * O seletor de peça, na coluna ao lado do painel (ou na gaveta, no celular):
 * busca no topo e a lista de resultados, que rola sozinha. Abre com o foco
 * no campo. Do campo, a seta para baixo entra na lista; nela, as setas, Home
 * e End passam de um resultado a outro (e a seta para cima no primeiro volta
 * ao campo); Enter escolhe. Esc limpa o texto e, com o campo vazio ou fora
 * dele, fecha.
 */
export function ProductSearch({
  title,
  zone,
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

  // Aberto da cena no celular, o foco vai ao título, sem subir o teclado virtual (`sceneOpenFocus`).
  const focusOnOpen = usePickerOpenFocus();
  const [openFocus] = useState(focusOnOpen);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    (openFocus === "titulo" ? titleRef : fieldRef).current?.focus();
  }, [fieldRef, openFocus]);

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
    if (event.key === "Escape") {
      event.preventDefault();
      if (event.target === fieldRef.current && texto !== "") {
        setTexto("");
      } else {
        onClose();
      }
      return;
    }
    moveInResults(event);
  }

  /** Setas entre o campo e os resultados à mostra (as opções de um grupo fechado não contam). */
  function moveInResults(event: KeyboardEvent<HTMLElement>) {
    const fromField = event.target === fieldRef.current;
    if (fromField && event.key !== "ArrowDown") return;
    const results = [
      ...event.currentTarget.querySelectorAll<HTMLButtonElement>(`[${RESULT_ATTRIBUTE}]`),
    ].filter((result) => result.closest("[hidden]") === null);
    const index = fromField ? -1 : results.indexOf(event.target as HTMLButtonElement);
    if (!fromField && index === -1) return;
    const target = listTarget(event.key, index, results.length);
    if (target === null) return;
    event.preventDefault();
    (target < 0 ? fieldRef.current : results[target])?.focus();
  }

  function changeCategory(next: CategoryId) {
    setCategoria(next);
    setEditError(null);
  }

  return (
    <section
      className={styles.search}
      data-accent={zone}
      aria-labelledby={ids.title}
      onKeyDown={handleKeyDown}
    >
      <div className={styles.header}>
        <h2 ref={titleRef} id={ids.title} className={styles.title} tabIndex={-1}>
          {title}
        </h2>
        <Button variant="ghost" size="compact" onClick={onClose}>
          Fechar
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
        <div className={styles.field}>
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
        </div>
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
