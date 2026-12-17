import { forwardRef, useId, type ReactNode } from "react";
import { PlusIcon, TrashIcon } from "./icons";
import styles from "./controls.module.css";

interface PieceProps {
  /** Nome da peça ("Gabinete", "Teclado"): o título do bloco. */
  name: string;
  /** Uma linha do que está escolhido ("Torre média branca"). */
  summary?: ReactNode;
  /** "Remover" no cabeçalho; sem ele, a peça não sai daqui. */
  onRemove?: () => void;
  /** Nome do botão para o leitor de tela; sem ele, "Remover <nome>". */
  removeLabel?: string;
  children: ReactNode;
}

/**
 * Uma peça dentro do cartão do grupo: o cabeçalho com o nome, o resumo e o
 * "Remover", e os campos dela. Uma região com o nome da peça, para achar os
 * campos de cada uma quando o grupo tem várias (teclado, mouse e tapete).
 */
export function Piece({ name, summary, onRemove, removeLabel, children }: PieceProps) {
  const titleId = useId();
  return (
    <section className={styles.piece} aria-labelledby={titleId}>
      <div className={styles.pieceHead}>
        <div>
          <h3 id={titleId} className={styles.pieceName}>
            {name}
          </h3>
          {summary && <p className={styles.pieceSummary}>{summary}</p>}
        </div>
        {onRemove && <RemoveButton label={removeLabel ?? `Remover ${name.toLowerCase()}`} onClick={onRemove} />}
      </div>
      <div className={styles.pieceBody}>{children}</div>
    </section>
  );
}

/** "Remover", com o nome da peça para o leitor de tela ("Remover teclado"). */
export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.remove} aria-label={label} onClick={onClick}>
      <TrashIcon />
      <span>Remover</span>
    </button>
  );
}

interface EmptyPieceProps {
  title: string;
  text: string;
  addLabel: string;
  onAdd: () => void;
}

/** O grupo ainda sem a peça: o que ela é e o botão de pôr. */
export function EmptyPiece({ title, text, addLabel, onAdd }: EmptyPieceProps) {
  return (
    <div className={styles.empty}>
      <h3 className={styles.emptyTitle}>{title}</h3>
      <p className={styles.emptyText}>{text}</p>
      <SoftButton icon={<PlusIcon />} onClick={onAdd}>
        {addLabel}
      </SoftButton>
    </div>
  );
}

interface SoftButtonProps {
  icon?: ReactNode;
  wide?: boolean;
  onClick: () => void;
  children: ReactNode;
  "aria-expanded"?: boolean;
  "aria-controls"?: string;
  "aria-disabled"?: boolean;
  "aria-describedby"?: string;
}

/** Botão na tinta do acento, para pôr uma peça ("Adicionar monitor"). */
export function SoftButton({ icon, wide = false, onClick, children, ...aria }: SoftButtonProps) {
  return (
    <button
      type="button"
      className={styles.soft}
      data-wide={wide || undefined}
      onClick={onClick}
      {...aria}
    >
      {icon && <span className={styles.softIcon}>{icon}</span>}
      {children}
    </button>
  );
}

/** Os botões de pôr as peças que faltam, um embaixo do outro. */
export const AddList = forwardRef<HTMLDivElement, { children: ReactNode }>(function AddList({ children }, ref) {
  return (
    <div ref={ref} className={styles.adds}>
      {children}
    </div>
  );
});

/** Um bloco de campos sem cabeçalho de peça (a mesa, o quarto). */
export function Fields({ children }: { children: ReactNode }) {
  return <div className={styles.fields}>{children}</div>;
}
