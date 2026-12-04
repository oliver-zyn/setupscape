import { useEffect, useRef } from "react";
import type { PublicProduct } from "@/lib/catalog/api";
import { describeResults } from "@/lib/panel/search";
import { shortSpecs } from "@/lib/parts/specs";
import panel from "./panel.module.css";
import styles from "./ProductSearch.module.css";
import type { CatalogSearch } from "./useCatalogSearch";

interface SearchResultsProps {
  search: CatalogSearch;
  /** Peças que já estão no lugar: aparecem como atuais, sem escolher de novo. */
  chosenIds: ReadonlySet<string>;
  /** Aviso ligado a cada botão de escolha (ex.: substituição de extra). */
  describedBy: string | undefined;
  onChoose: (product: PublicProduct) => void;
}

function statusText(search: CatalogSearch): string {
  switch (search.status) {
    case "loading":
      return "Buscando peças…";
    case "error":
      return "";
    case "empty":
      return describeResults(0, 0);
    case "ready":
      return describeResults(search.produtos.length, search.total);
  }
}

/** Status, lista de peças e "carregar mais" da busca. */
export function SearchResults({ search, chosenIds, describedBy, onChoose }: SearchResultsProps) {
  const listRef = useRef<HTMLUListElement>(null);
  /** Depois de "carregar mais", o foco vai para a primeira peça nova. */
  const focusIndex = useRef<number | null>(null);
  const count = search.produtos.length;

  useEffect(() => {
    const index = focusIndex.current;
    if (index === null || count <= index) return;
    focusIndex.current = null;
    listRef.current?.querySelectorAll<HTMLButtonElement>("button")[index]?.focus();
  }, [count]);

  function loadMore() {
    focusIndex.current = count;
    search.loadMore();
  }

  return (
    <div className={styles.results} aria-busy={search.status === "loading"}>
      <p className={styles.status} role="status">
        {statusText(search)}
      </p>
      {search.error && (
        <div className={panel.errorBox}>
          <p role="alert">{search.error}</p>
          <button type="button" className={panel.secondaryButton} onClick={search.retry}>
            Tentar de novo
          </button>
        </div>
      )}
      {count > 0 && (
        <ul ref={listRef} className={styles.list} data-stale={search.status === "loading"}>
          {search.produtos.map((product) => (
            <li key={product.id}>
              <ResultButton
                product={product}
                chosen={chosenIds.has(product.id)}
                describedBy={describedBy}
                onChoose={onChoose}
              />
            </li>
          ))}
        </ul>
      )}
      {search.hasMore && (
        <button
          type="button"
          className={panel.secondaryButton}
          aria-disabled={search.loadingMore}
          onClick={search.loadingMore ? undefined : loadMore}
        >
          {search.loadingMore ? "Carregando…" : "Carregar mais"}
        </button>
      )}
      {search.moreError && (
        <p className={panel.error} role="alert">
          {search.moreError}
        </p>
      )}
    </div>
  );
}

interface ResultButtonProps {
  product: PublicProduct;
  chosen: boolean;
  describedBy: string | undefined;
  onChoose: (product: PublicProduct) => void;
}

/** A linha inteira é o botão: o nome lido pelo leitor de tela é o da peça. */
function ResultButton({ product, chosen, describedBy, onChoose }: ResultButtonProps) {
  const details = [product.marca, ...shortSpecs(product)].join(" · ");
  return (
    <button
      type="button"
      className={styles.result}
      aria-disabled={chosen || undefined}
      aria-describedby={chosen ? undefined : describedBy}
      onClick={chosen ? undefined : () => onChoose(product)}
    >
      <span className={styles.resultName}>{product.nome}</span>
      <span className={styles.resultDetails}>{details}</span>
      {chosen && <span className={styles.badge}>Atual</span>}
    </button>
  );
}
