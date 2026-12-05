import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import type { PublicProduct } from "@/lib/catalog/api";
import { describeResults } from "@/lib/panel/search";
import panel from "./panel.module.css";
import styles from "./ProductSearch.module.css";
import { ResultGroup } from "./ResultGroup";
import type { CatalogSearch } from "./useCatalogSearch";

/**
 * Marca os botões da lista que as setas percorrem: `peca` (uma peça ou um
 * grupo de variantes) e `opcao` (uma variante dentro do grupo aberto).
 */
export const RESULT_ATTRIBUTE = "data-result";

interface SearchResultsProps {
  search: CatalogSearch;
  /** Peças que já estão no lugar: aparecem como atuais, sem escolher de novo. */
  chosenIds: ReadonlySet<string>;
  /** Aviso ligado a cada botão de escolha (ex.: substituição de extra). */
  describedBy: string | undefined;
  /** Algum chip ligado: a dica da lista vazia fala dos filtros. */
  filtered?: boolean;
  /** Controle ao lado da contagem (a ordem da lista). */
  controls?: ReactNode;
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
      return describeResults(search.grupos.length, search.total);
  }
}

/**
 * Status, lista de peças (variantes juntas num item) e "carregar mais" da
 * busca, numa área que rola sozinha sob o campo.
 */
export function SearchResults({
  search,
  chosenIds,
  describedBy,
  filtered = false,
  controls,
  onChoose,
}: SearchResultsProps) {
  const listRef = useRef<HTMLUListElement>(null);
  /** Depois de "carregar mais", o foco vai para a primeira peça nova. */
  const focusIndex = useRef<number | null>(null);
  const count = search.grupos.length;

  useEffect(() => {
    const index = focusIndex.current;
    if (index === null || count <= index) return;
    focusIndex.current = null;
    listRef.current?.querySelectorAll<HTMLButtonElement>(`[${RESULT_ATTRIBUTE}="peca"]`)[index]?.focus();
  }, [count]);

  function loadMore() {
    focusIndex.current = count;
    search.loadMore();
  }

  return (
    <div className={styles.results} aria-busy={search.status === "loading"}>
      <div className={styles.statusRow}>
        <p className={styles.status} role="status">
          {statusText(search)}
        </p>
        {controls}
      </div>
      {search.status === "empty" && (
        <p className={styles.hint}>
          {filtered ? "Desligue um filtro ou busque por outro nome." : "Busque por outro nome ou pela marca."}
        </p>
      )}
      {search.error && (
        <div className={panel.errorBox}>
          <p role="alert">{search.error}</p>
          <Button variant="secondary" onClick={search.retry}>
            Tentar de novo
          </Button>
        </div>
      )}
      {count > 0 && (
        <ul ref={listRef} className={styles.list} data-stale={search.status === "loading"}>
          {search.grupos.map((group) => (
            <li key={group.key}>
              <ResultGroup
                group={group}
                chosenIds={chosenIds}
                describedBy={describedBy}
                onChoose={onChoose}
              />
            </li>
          ))}
        </ul>
      )}
      {search.hasMore && (
        <Button
          variant="secondary"
          className={styles.more}
          loading={search.loadingMore}
          loadingText="Carregando…"
          onClick={loadMore}
        >
          Carregar mais
        </Button>
      )}
      {search.moreError && (
        <p className={panel.error} role="alert">
          {search.moreError}
        </p>
      )}
    </div>
  );
}
