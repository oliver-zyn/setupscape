import type { PartsGroup, PartsGroupId } from "@/lib/parts/parts-list";
import type { AccentZone } from "@/store/accent-zone";
import { PartsLineRow } from "./PartsLineRow";
import styles from "./PartsList.module.css";

interface PartsListProps {
  /** Linhas prontas, de `buildPartsList`. */
  groups: readonly PartsGroup[];
}

/**
 * As peças do setup por grupo (PC, Monitor, Periféricos, Cadeira, Extras).
 * Cada grupo mora na zona de cor de mesmo nome: o ponto do título, a tinta
 * da linha aberta e o anel de foco são da cor dele, como no editor.
 */
export function PartsList({ groups }: PartsListProps) {
  if (groups.length === 0) {
    return <p className={styles.empty}>Nenhuma peça neste setup.</p>;
  }
  return (
    <div className={styles.groups}>
      {groups.map((group) => (
        <section key={group.id} className={styles.group} data-accent={zoneOfGroup(group.id)}>
          <h3 className={styles.groupTitle}>
            <span className={styles.dot} aria-hidden="true" />
            {group.label}
          </h3>
          <dl className={styles.lines}>
            {group.lines.map((line) => (
              <PartsLineRow key={line.key} line={line} />
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

/** Os grupos da lista têm os nomes das zonas de cor do editor. */
function zoneOfGroup(group: PartsGroupId): AccentZone {
  return group;
}
