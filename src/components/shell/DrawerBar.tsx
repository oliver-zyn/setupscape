import { useRef, type KeyboardEvent, type ReactNode, type Ref } from "react";
import type { PanelTab } from "@/lib/ui/panel-visibility";
import { drawerHandleLabel } from "@/lib/ui/panels";
import styles from "./DrawerBar.module.css";

export const PANEL_TABS: readonly { id: PanelTab; label: string }[] = [
  { id: "pecas", label: "Peças" },
  { id: "cena", label: "Cena" },
];

/** Ids de uma aba e do `tabpanel` que ela mostra. */
export interface TabIds {
  tab: string;
  panel: string;
}

interface DrawerBarProps {
  open: boolean;
  tab: PanelTab;
  /** Ids dos dois painéis (os `aside`), que a alça mostra e esconde. */
  panelIds: Readonly<Record<PanelTab, string>>;
  tabIds: Readonly<Record<PanelTab, TabIds>>;
  onToggle: () => void;
  onTab: (tab: PanelTab) => void;
  handleRef?: Ref<HTMLButtonElement>;
  ref?: Ref<HTMLDivElement>;
}

/** Teclas do padrão de abas: as setas passam de uma aba para a outra; Home e End vão às pontas. */
export function tabAfterKey(key: string, current: PanelTab): PanelTab | null {
  const count = PANEL_TABS.length;
  const index = PANEL_TABS.findIndex((candidate) => candidate.id === current);
  const targets = new Map([
    ["ArrowRight", (index + 1) % count],
    ["ArrowLeft", (index + count - 1) % count],
    ["Home", 0],
    ["End", count - 1],
  ]);
  const target = targets.get(key);
  return target === undefined ? null : (PANEL_TABS[target]?.id ?? null);
}

/**
 * Topo da gaveta do celular: a alça (um botão: tocar abre e recolhe) e as
 * abas "Peças" e "Cena". Recolhida, a gaveta mostra só isto. Cada aba
 * aponta para o `tabpanel` dela (`DrawerTabPanel`), dentro do painel.
 */
export function DrawerBar({
  open,
  tab,
  panelIds,
  tabIds,
  onToggle,
  onTab,
  handleRef,
  ref,
}: DrawerBarProps) {
  const tabRefs = useRef(new Map<PanelTab, HTMLButtonElement>());

  function moveWithKeys(event: KeyboardEvent<HTMLDivElement>) {
    const next = tabAfterKey(event.key, tab);
    if (next === null) {
      return;
    }
    event.preventDefault();
    onTab(next);
    tabRefs.current.get(next)?.focus();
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
      <div role="tablist" aria-label="Painéis" className={styles.tabs} onKeyDown={moveWithKeys}>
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
            id={tabIds[id].tab}
            type="button"
            role="tab"
            className={styles.tab}
            aria-selected={id === tab}
            aria-controls={tabIds[id].panel}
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

interface DrawerTabPanelProps {
  ids: TabIds;
  /** A gaveta está valendo (tela estreita): só aí existem as abas. */
  inDrawer: boolean;
  children: ReactNode;
}

/**
 * O conteúdo de um painel. Na gaveta, é o `tabpanel` da aba dele, nomeado
 * por ela; no computador, onde não há abas, só um bloco (o painel continua
 * sendo o `aside` com nome).
 */
export function DrawerTabPanel({ ids, inDrawer, children }: DrawerTabPanelProps) {
  return (
    <div
      id={ids.panel}
      role={inDrawer ? "tabpanel" : undefined}
      aria-labelledby={inDrawer ? ids.tab : undefined}
    >
      {children}
    </div>
  );
}
