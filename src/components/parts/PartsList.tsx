import {
  LOADING_TEXT,
  partsListAsText,
  type PartsGroup,
  type PartsLine,
} from "@/lib/parts/parts-list";
import { CopyPartsButton } from "./CopyPartsButton";
import styles from "./PartsList.module.css";

interface PartsListProps {
  /** Linhas prontas, de `buildPartsList`. */
  groups: readonly PartsGroup[];
  title?: string;
  /** Mostra o botão "Copiar lista" (texto de `partsListAsText`). */
  copyable?: boolean;
}

/** A lista das peças escolhidas, sem estado: só mostra as linhas recebidas. */
export function PartsList({ groups, title = "Peças do setup", copyable = false }: PartsListProps) {
  return (
    <div className={styles.parts}>
      <div className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        {copyable && groups.length > 0 && <CopyPartsButton text={partsListAsText(groups)} />}
      </div>
      {groups.length === 0 ? (
        <p className={styles.empty}>Nenhuma peça escolhida ainda.</p>
      ) : (
        groups.map((group) => (
          <section key={group.id} className={styles.group}>
            <h3 className={styles.groupTitle}>{group.label}</h3>
            <dl className={styles.lines}>
              {group.lines.map((line) => (
                <PartsLineItem key={line.key} line={line} />
              ))}
            </dl>
          </section>
        ))
      )}
    </div>
  );
}

function PartsLineItem({ line }: { line: PartsLine }) {
  if (line.status === "loading") {
    return (
      <div className={styles.line}>
        <dt className={styles.category}>{line.categoryLabel}</dt>
        <dd className={styles.loading}>{LOADING_TEXT}</dd>
      </div>
    );
  }
  const details = line.specs.join(" · ");
  return (
    <div className={styles.line}>
      <dt className={styles.category}>{line.categoryLabel}</dt>
      <dd className={styles.name}>
        {line.quantity > 1 && <span className={styles.quantity}>{line.quantity}× </span>}
        {line.name}
      </dd>
      {(details !== "" || line.color) && (
        <dd className={styles.details}>
          {details}
          {line.color && (
            <span className={styles.color}>
              <span className={styles.swatch} style={{ backgroundColor: line.color }} aria-hidden="true" />
              cor {line.color}
            </span>
          )}
        </dd>
      )}
    </div>
  );
}
