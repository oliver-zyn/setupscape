"use client";

import { Accordion } from "@base-ui/react/accordion";
import type { CSSProperties, ReactNode } from "react";
import { ChevronRightIcon } from "./icons";
import styles from "./controls.module.css";

/**
 * Uma lista de linhas que abrem uma de cada vez (Accordion da Base UI): as
 * peças de dentro do PC, as decorações. Fechada, cada linha mostra o nome e
 * o resumo; aberta, os campos dela.
 */
export function Rows({
  value,
  onValueChange,
  children,
}: {
  /** As linhas abertas, quando quem usa decide (abrir a peça que acabou de entrar). */
  value?: string[];
  onValueChange?: (value: string[]) => void;
  children: ReactNode;
}) {
  return (
    <Accordion.Root
      className={styles.rows}
      value={value}
      onValueChange={onValueChange ? (next) => onValueChange(next as string[]) : undefined}
    >
      {children}
    </Accordion.Root>
  );
}

interface RowProps {
  value: string;
  name: string;
  /** Uma linha do que está escolhido ("ATX preta"). */
  summary?: ReactNode;
  /** A cor da peça, na bolinha da frente; sem ela, nenhuma. */
  dot?: string | null;
  children: ReactNode;
}

export function Row({ value, name, summary, dot = null, children }: RowProps) {
  return (
    <Accordion.Item value={value} className={styles.row}>
      <Accordion.Header className={styles.rowHeader}>
        <Accordion.Trigger className={styles.rowButton}>
          {dot && <span className={styles.rowDot} style={{ "--swatch": dot } as CSSProperties} aria-hidden="true" />}
          <span className={styles.rowText}>
            <span className={styles.rowName}>{name}</span>
            {summary && <span className={styles.rowSummary}>{summary}</span>}
          </span>
          <ChevronRightIcon />
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Panel className={styles.rowBody}>{children}</Accordion.Panel>
    </Accordion.Item>
  );
}

/** As ações da linha aberta ("Remover"), no rodapé dela. */
export function RowTools({ children }: { children: ReactNode }) {
  return <div className={styles.rowTools}>{children}</div>;
}
