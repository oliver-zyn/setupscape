import { useRef } from "react";
import { Button } from "@/components/ui/Button";
import type { CategoryId } from "@/lib/catalog/categories";
import { facetGroupLabel, facetsFor } from "@/lib/catalog/facets";
import styles from "./ProductSearch.module.css";

interface ProductSearchFiltersProps {
  categoria: CategoryId;
  /** Ids dos chips ligados. */
  active: readonly string[];
  /** Contagem de cada chip (`null` enquanto a primeira busca não chega). */
  counts: ReadonlyMap<string, number> | null;
  onToggle: (id: string) => void;
  onClear: () => void;
}

const countFormat = new Intl.NumberFormat("pt-BR");

/** "Curvo, 151 resultados", "Curvo, 1 resultado", "Curvo, nenhum resultado". */
export function chipAccessibleName(label: string, count: number | undefined): string {
  if (count === undefined) return label;
  if (count === 0) return `${label}, nenhum resultado`;
  return `${label}, ${countFormat.format(count)} ${count === 1 ? "resultado" : "resultados"}`;
}

/**
 * Chips de filtro da categoria, cada um um botão de alternância com a
 * contagem de resultados que daria junto dos ligados. Chip com zero fica
 * apagado, mas no Tab e anunciado (`aria-disabled`), a não ser que esteja
 * ligado. "Limpar filtros" desliga todos e devolve o foco ao primeiro chip.
 */
export function ProductSearchFilters({
  categoria,
  active,
  counts,
  onToggle,
  onClear,
}: ProductSearchFiltersProps) {
  const groupRef = useRef<HTMLDivElement>(null);
  const facets = facetsFor(categoria);
  const label = facetGroupLabel(categoria);
  if (facets.length === 0 || label === undefined) return null;
  const pressed = new Set(active);

  function clear() {
    onClear();
    groupRef.current?.querySelector("button")?.focus();
  }

  return (
    <div className={styles.filters}>
      <div ref={groupRef} role="group" aria-label={label} className={styles.chips}>
        {facets.map((facet) => {
          const on = pressed.has(facet.id);
          const count = counts?.get(facet.id);
          const unavailable = !on && count === 0;
          return (
            <button
              key={facet.id}
              type="button"
              className={styles.chip}
              aria-pressed={on}
              aria-disabled={unavailable || undefined}
              aria-label={chipAccessibleName(facet.label, count)}
              onClick={unavailable ? undefined : () => onToggle(facet.id)}
            >
              {on && <CheckIcon />}
              <span>{facet.label}</span>
              {count !== undefined && (
                <span className={styles.chipCount} aria-hidden="true">
                  {countFormat.format(count)}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {active.length > 0 && (
        <Button variant="ghost" size="compact" className={styles.clearFilters} onClick={clear}>
          Limpar filtros
        </Button>
      )}
    </div>
  );
}

/** O sinal de ligado além da cor: um visto antes do nome. */
function CheckIcon() {
  return (
    <svg
      className={styles.chipCheck}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
