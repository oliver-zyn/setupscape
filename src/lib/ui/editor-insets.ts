import { NO_INSETS, type StageInsets } from "./stage-insets";

/** A interface do editor por cima do palco, medida do DOM, em px. */
export interface EditorChrome {
  header: number;
  /** Aviso de cópia sob o cabeçalho; 0 sem aviso. */
  notice: number;
  /** Onde acaba o cartão do grupo, a partir da borda esquerda (computador). */
  cardRight: number;
  /** A faixa de baixo com a doca e a barra da câmera. */
  bottom: number;
  /** A altura da folha do grupo (celular). */
  sheet: number;
}

export const NO_EDITOR_CHROME: EditorChrome = { header: 0, notice: 0, cardRight: 0, bottom: 0, sheet: 0 };

export interface EditorLayout {
  /** Janela estreita: o grupo abre numa folha embaixo, em vez do cartão. */
  sheetMode: boolean;
  /** Um grupo aberto (o cartão ou a folha). */
  groupOpen: boolean;
  /** Modo de visualização: só a cena, sem interface por cima. */
  viewMode: boolean;
}

/** As faixas do canvas cobertas pela interface do editor, para a câmera centrar o setup no que sobra. */
export function editorInsets(chrome: EditorChrome, layout: EditorLayout): StageInsets {
  if (layout.viewMode) return NO_INSETS;
  const top = chrome.header + chrome.notice;
  if (layout.sheetMode) {
    return { top, right: 0, bottom: chrome.bottom + (layout.groupOpen ? chrome.sheet : 0), left: 0 };
  }
  return { top, right: 0, bottom: chrome.bottom, left: layout.groupOpen ? chrome.cardRight : 0 };
}

/** A troca que mexe nas faixas: `abriu` usa a curva de entrada; `fechou`, a de saída; sem troca, `null`. */
export function editorLayoutChange(before: EditorLayout, after: EditorLayout): "abriu" | "fechou" | null {
  if (before.sheetMode !== after.sheetMode) return null;
  if (before.viewMode !== after.viewMode) return after.viewMode ? "fechou" : "abriu";
  if (after.viewMode || before.groupOpen === after.groupOpen) return null;
  return after.groupOpen ? "abriu" : "fechou";
}
