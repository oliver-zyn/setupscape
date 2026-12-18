"use client";

import { useId, useState } from "react";
import { ChevronRightIcon } from "@/components/ui/icons";
import type { PartsLine } from "@/lib/parts/parts-list";
import { PartsLineRow } from "./PartsLineRow";
import styles from "./PartsList.module.css";

/** "Por dentro (N)": as peças de dentro do PC, recolhidas; fechadas, saem da tabulação e do leitor de tela. */
export function PartsInside({ lines }: { lines: readonly PartsLine[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();

  return (
    <div className={styles.inside}>
      <button
        type="button"
        className={styles.insideButton}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
      >
        <ChevronRightIcon />
        Por dentro ({lines.length})
      </button>
      <dl id={listId} className={`${styles.lines} ${styles.insideLines}`} hidden={!open}>
        {lines.map((line) => (
          <PartsLineRow key={line.key} line={line} />
        ))}
      </dl>
    </div>
  );
}
