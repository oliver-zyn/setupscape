import type { KeyboardEvent } from "react";
import { CATEGORIES, type CategoryId } from "@/lib/catalog/categories";
import styles from "./ProductSearch.module.css";

interface CategoryTabsProps {
  categories: readonly CategoryId[];
  value: CategoryId;
  /** Prefixo único dos ids das abas (veja `categoryTabId`). */
  idPrefix: string;
  panelId: string;
  onChange: (categoria: CategoryId) => void;
}

export function categoryTabId(idPrefix: string, categoria: CategoryId): string {
  return `${idPrefix}-aba-${categoria}`;
}

/** Abas de categoria (padrão ARIA: setas, Home e End trocam de aba). */
export function CategoryTabs({ categories, value, idPrefix, panelId, onChange }: CategoryTabsProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = categories.indexOf(value);
    const last = categories.length - 1;
    const target = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    }[event.key];
    const next = target === undefined ? undefined : categories[target];
    if (!next) return;
    event.preventDefault();
    onChange(next);
    document.getElementById(categoryTabId(idPrefix, next))?.focus();
  }

  return (
    <div className={styles.tabs} role="tablist" aria-label="Categoria">
      {categories.map((categoria) => {
        const selected = categoria === value;
        return (
          <button
            key={categoria}
            id={categoryTabId(idPrefix, categoria)}
            type="button"
            role="tab"
            className={styles.tab}
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(categoria)}
            onKeyDown={handleKeyDown}
          >
            {CATEGORIES[categoria].label}
          </button>
        );
      })}
    </div>
  );
}
