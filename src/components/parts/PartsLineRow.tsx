"use client";

import { useId, useState } from "react";
import { LOADING_TEXT, type PartsLine } from "@/lib/parts/parts-list";
import { isMeasure } from "@/lib/ui/measure";
import styles from "./PartsList.module.css";

/**
 * Uma peça na lista da página do setup: a categoria e, à direita, a medida
 * principal na mono ("27\"", "12 GB GDDR6X"); embaixo, o nome curto em
 * largura condensada, com o "2×" na frente quando há mais de uma. A linha
 * inteira é um botão que abre o detalhe: o nome completo (também no `title`),
 * as especificações e a cor escolhida.
 */
export function PartsLineRow({ line }: { line: PartsLine }) {
  const [open, setOpen] = useState(false);
  const detailId = useId();

  if (line.status === "loading") {
    return (
      <div className={styles.line}>
        <dt className={styles.category}>{line.categoryLabel}</dt>
        <dd className={styles.loading}>{LOADING_TEXT}</dd>
      </div>
    );
  }

  const measure = line.specs.find(isMeasure);
  return (
    <div className={styles.line} data-aberta={open}>
      <dt className={styles.category}>{line.categoryLabel}</dt>
      <dd>
        <button
          type="button"
          className={styles.row}
          aria-expanded={open}
          aria-controls={detailId}
          title={line.fullName}
          onClick={() => setOpen((current) => !current)}
        >
          <span className={styles.name}>
            {line.quantity > 1 && <span className={styles.quantity}>{line.quantity}× </span>}
            {line.shortName}
          </span>
          {measure !== undefined && <span className={styles.measure}>{measure}</span>}
          <span className={styles.chevron} aria-hidden="true">
            <ChevronIcon />
          </span>
        </button>
      </dd>
      <dd id={detailId} className={styles.detail} hidden={!open}>
        <p className={styles.fullName}>{line.fullName}</p>
        {line.specs.length > 0 && (
          <ul className={styles.specs} aria-label="Especificações">
            {line.specs.map((spec, index) => (
              <li key={`${index}:${spec}`} className={isMeasure(spec) ? styles.mono : undefined}>
                {spec}
              </li>
            ))}
          </ul>
        )}
        {line.color && (
          <p className={styles.color}>
            <span className={styles.swatch} style={{ backgroundColor: line.color }} aria-hidden="true" />
            cor <span className={styles.mono}>{line.color}</span>
          </p>
        )}
      </dd>
    </div>
  );
}

function ChevronIcon() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
