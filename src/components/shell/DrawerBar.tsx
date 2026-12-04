import { useRef, type KeyboardEvent, type Ref } from "react";
import { drawerHandleLabel } from "@/lib/ui/panels";
import styles from "./DrawerBar.module.css";

export type PanelTab = "pecas" | "cena";

export const PANEL_TABS: readonly { id: PanelTab; label: string }[] = [
  { id: "pecas", label: "Peças" },
  { id: "cena", label: "Cena" },
];

interface DrawerBarProps {
  open: boolean;
  tab: PanelTab;
  /** Id do painel de cada aba. */
  panelIds: Readonly<Record<PanelTab, string>>;
  onToggle: () => void;
  onTab: (tab: PanelTab) => void;
  handleRef?: Ref<HTMLButtonElement>;
  ref?: Ref<HTMLDivElement>;
}

/**
 * Topo da gaveta do celular: a alça (um botão: tocar abre e recolhe) e as
 * abas "Peças" e "Cena". Recolhida, a gaveta mostra só isto. As setas
 * passam de uma aba para a outra, como no padrão de abas.
 */
export function DrawerBar({ open, tab, panelIds, onToggle, onTab, handleRef, ref }: DrawerBarProps) {
  const tabRefs = useRef(new Map<PanelTab, HTMLButtonElement>());

  function moveWithArrows(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    const index = PANEL_TABS.findIndex((candidate) => candidate.id === tab);
    const next = PANEL_TABS[(index + step + PANEL_TABS.length) % PANEL_TABS.length]!;
    onTab(next.id);
    tabRefs.current.get(next.id)?.focus();
  }

  return (
    <div ref={ref} className={styles.bar}>
      <button
        ref={handleRef}
        type="button"
        className={styles.handle}
        aria-label={drawerHandleLabel(open)}
        aria-expanded={open}
        aria-controls={`${panelIds.pecas} ${panelIds.cena}`}
        onClick={onToggle}
      >
        <span className={styles.grip} aria-hidden="true" />
      </button>
      <div role="tablist" aria-label="Painéis" className={styles.tabs} onKeyDown={moveWithArrows}>
        {PANEL_TABS.map(({ id, label }) => (
          <button
            key={id}
            ref={(element) => {
              if (element) {
                tabRefs.current.set(id, element);
              } else {
                tabRefs.current.delete(id);
              }
            }}
            type="button"
            role="tab"
            className={styles.tab}
            aria-selected={id === tab}
            aria-controls={panelIds[id]}
            tabIndex={id === tab ? 0 : -1}
            onClick={() => onTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
