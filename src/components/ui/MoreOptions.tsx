"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "./icons";
import styles from "./controls.module.css";

interface MoreOptionsProps {
  /** O resumo do que está lá dentro, à direita ("3 ventoinhas, no chão"). */
  summary?: ReactNode;
  /** Complemento do nome só para o leitor de tela ("do gabinete"). */
  spokenSuffix?: string;
  children: ReactNode;
}

/**
 * "Mais opções": os detalhes finos de uma peça, numa sanfona que começa
 * fechada (Collapsible da Base UI). O resumo diz o que está escolhido sem
 * precisar abrir.
 */
export function MoreOptions({ summary, spokenSuffix, children }: MoreOptionsProps) {
  return (
    <Collapsible.Root className={styles.more}>
      <Collapsible.Trigger className={styles.moreButton}>
        <ChevronRightIcon />
        <span>
          Mais opções
          {spokenSuffix && <span className="visually-hidden"> {spokenSuffix}</span>}
        </span>
        {summary && <span className={styles.moreSummary}>{summary}</span>}
      </Collapsible.Trigger>
      <Collapsible.Panel className={styles.moreBody}>{children}</Collapsible.Panel>
    </Collapsible.Root>
  );
}
