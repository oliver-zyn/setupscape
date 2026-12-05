import { useId } from "react";
import type { CategoryId } from "@/lib/catalog/categories";
import { ordersFor, SEARCH_ORDERS, type SearchOrder } from "@/lib/catalog/facets";
import styles from "./ProductSearch.module.css";

const ORDER_LABELS: Readonly<Record<SearchOrder, string>> = {
  relevancia: "Relevância",
  tamanho: "Tamanho",
};

function isSearchOrder(value: string): value is SearchOrder {
  return (SEARCH_ORDERS as readonly string[]).includes(value);
}

interface ProductSearchSortProps {
  categoria: CategoryId;
  value: SearchOrder;
  onChange: (ordem: SearchOrder) => void;
}

/**
 * Ordem da lista, ao lado da contagem: "Relevância" (a de sempre) e, onde a
 * categoria tem medida, "Tamanho" (maior primeiro). Uma ordem só: nada.
 */
export function ProductSearchSort({ categoria, value, onChange }: ProductSearchSortProps) {
  const id = useId();
  const orders = ordersFor(categoria);
  if (orders.length < 2) return null;
  return (
    <div className={styles.sortField}>
      <label htmlFor={id} className="visually-hidden">
        Ordenar por
      </label>
      <select
        id={id}
        className={styles.sort}
        value={value}
        onChange={(event) => {
          if (isSearchOrder(event.target.value)) onChange(event.target.value);
        }}
      >
        {orders.map((ordem) => (
          <option key={ordem} value={ordem}>
            {ORDER_LABELS[ordem]}
          </option>
        ))}
      </select>
    </div>
  );
}
