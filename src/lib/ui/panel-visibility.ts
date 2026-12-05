/** Aba da gaveta do celular: o painel de peças ou o da cena. */
export type PanelTab = "pecas" | "cena";

/** O estado da casca do editor que decide o que está à mostra. */
export interface PanelsLayout {
  /** Tela estreita: os painéis viram a gaveta inferior. */
  drawerMode: boolean;
  /** Computador: os dois painéis à mostra (botão de menu ou `\`). */
  panelsOpen: boolean;
  /** Celular: a gaveta aberta. */
  drawerOpen: boolean;
  /** Celular: a aba da gaveta. */
  tab: PanelTab;
}

/**
 * O painel está à mostra: no computador, com os painéis abertos (os dois
 * entram e saem juntos); no celular, com a gaveta aberta na aba dele. O
 * seletor de peça mora ao lado do painel de peças (na gaveta, no lugar dele)
 * e só fica aberto enquanto ele está à mostra.
 */
export function panelShown(layout: PanelsLayout, panel: PanelTab): boolean {
  return layout.drawerMode ? layout.drawerOpen && layout.tab === panel : layout.panelsOpen;
}
