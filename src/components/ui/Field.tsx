import type { ReactNode } from "react";
import styles from "./controls.module.css";

interface FieldHeadProps {
  /** Id do rótulo, para o controle apontar com `aria-labelledby`. */
  labelId: string;
  label: string;
  /** Complemento só para o leitor de tela ("do monitor 2"). */
  spokenSuffix?: string;
  /** A escolha da vez, à direita do rótulo ("Preto", "27 polegadas"). */
  value?: ReactNode;
  /** Rótulo fora da vista (o controle se explica sozinho), mas ainda no nome. */
  hideLabel?: boolean;
}

/**
 * O topo de um campo do cartão: a pergunta à esquerda, em caixa normal, e a
 * escolha da vez à direita. Um nível só: nada de rótulo de seção acima dele.
 */
export function FieldHead({ labelId, label, spokenSuffix, value, hideLabel = false }: FieldHeadProps) {
  if (hideLabel) {
    return (
      <span id={labelId} className="visually-hidden">
        {label}
        {spokenSuffix && ` ${spokenSuffix}`}
      </span>
    );
  }
  return (
    <div className={styles.head}>
      <span id={labelId} className={styles.label}>
        {label}
        {spokenSuffix && <span className="visually-hidden"> {spokenSuffix}</span>}
      </span>
      {value !== undefined && value !== null && value !== "" && (
        <span className={styles.value}>{value}</span>
      )}
    </div>
  );
}

/** Uma linha de apoio embaixo de um campo: um motivo, um aviso curto. */
export function FieldNote({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className={styles.note}>
      {children}
    </p>
  );
}
