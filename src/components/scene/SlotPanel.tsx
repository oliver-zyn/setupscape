import { SLOT_GROUPS, SLOTS, type SlotGroupId } from "@/lib/scene/slots";
import styles from "./SlotPanel.module.css";

interface SlotPanelProps {
  /** Alvo do `aria-controls` dos rótulos da cena. */
  id: string;
  selectedGroup: SlotGroupId | null;
}

/** Painel provisório: mostra o slot escolhido na cena (a escolha de itens é a T10). */
export function SlotPanel({ id, selectedGroup }: SlotPanelProps) {
  const group = SLOT_GROUPS.find((candidate) => candidate.id === selectedGroup);

  return (
    <aside id={id} className={styles.panel} aria-label="Painel do setup">
      <h2 className={styles.panelTitle}>
        {group ? group.label : "Monte seu setup"}
      </h2>
      <p className={styles.status} role="status">
        {group ? `Painel mostrando: ${group.label}` : ""}
      </p>
      {group ? (
        <ul className={styles.slotList}>
          {group.slots.map((slot) => (
            <li key={slot}>
              {SLOTS[slot].label}: nenhum item escolhido
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.hint}>
          Clique em um marcador da cena para escolher o que vai em cada lugar.
        </p>
      )}
    </aside>
  );
}
