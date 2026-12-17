"use client";

import type { Ref } from "react";
import { Button } from "@/components/ui/Button";
import styles from "./InteriorBar.module.css";

interface InteriorBarProps {
  onExit: () => void;
  ref?: Ref<HTMLDivElement>;
}

/** Texto do botão que fecha o "Ver por dentro". */
export const INTERIOR_EXIT_LABEL = "Sair do interior";

/**
 * A faixa do "Ver por dentro", no topo do palco (no lugar dos marcadores,
 * que somem): como girar a câmera e o botão de voltar à cena.
 */
export function InteriorBar({ onExit, ref }: InteriorBarProps) {
  return (
    <div ref={ref} className={styles.bar} role="group" aria-label="Ver por dentro">
      <p className={styles.hint}>Arraste para girar em volta do PC; a roda ou a pinça aproximam.</p>
      <Button size="compact" onClick={onExit}>
        {INTERIOR_EXIT_LABEL}
      </Button>
    </div>
  );
}
