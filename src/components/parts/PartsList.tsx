import { zoneOfEditorGroup } from "@/lib/editor/groups";
import type { PartsGroup } from "@/lib/parts/parts-list";
import { PartsInside } from "./PartsInside";
import { PartsLineRow } from "./PartsLineRow";
import styles from "./PartsList.module.css";

interface PartsListProps {
  /** Linhas prontas, de `buildPartsList`. */
  groups: readonly PartsGroup[];
}

/**
 * As peças do setup por grupo, na ordem do que se vê (Mesa, Monitor,
 * Periféricos, Cadeira, PC, Decoração). Cada grupo mora na zona de cor do
 * grupo de mesmo nome no editor: o ponto do título, a tinta da linha aberta
 * e o anel de foco são da cor dele. No PC, as peças de dentro ficam
 * recolhidas em "Por dentro". Sem peças, quem usa nem mostra a lista.
 */
export function PartsList({ groups }: PartsListProps) {
  return (
    <div className={styles.groups}>
      {groups.map((group) => (
        <section key={group.id} className={styles.group} data-accent={zoneOfEditorGroup(group.id)}>
          <h3 className={styles.groupTitle}>
            <span className={styles.dot} aria-hidden="true" />
            {group.label}
          </h3>
          {group.lines.length > 0 && (
            <dl className={styles.lines}>
              {group.lines.map((line) => (
                <PartsLineRow key={line.key} line={line} />
              ))}
            </dl>
          )}
          {group.inside.length > 0 && <PartsInside lines={group.inside} />}
        </section>
      ))}
    </div>
  );
}
