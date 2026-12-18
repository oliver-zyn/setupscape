import type { MotionTiming } from "./motion-tokens";

/** Faixas do canvas cobertas pela interface, em px: a câmera centra o setup no espaço livre. */
export interface StageInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSETS: StageInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/** Medidas da interface tiradas do DOM, em px (larguras dos painéis, alturas do resto). */
export interface ChromeSizes {
  header: number;
  /** Aviso de cópia sob o cabeçalho; 0 sem aviso. */
  notice: number;
  leftPanel: number;
  rightPanel: number;
  /** Gaveta recolhida: só a alça e as abas. */
  drawerPeek: number;
  drawerOpen: number;
}

export const NO_CHROME: ChromeSizes = {
  header: 0,
  notice: 0,
  leftPanel: 0,
  rightPanel: 0,
  drawerPeek: 0,
  drawerOpen: 0,
};

/** Uma medida e o modo em que o CSS a desenhou, que pode ainda não ser o do estado da casca. */
export interface ChromeMeasure {
  sizes: ChromeSizes;
  drawerMode: boolean;
}

/**
 * A câmera já pode enquadrar: há medida e ela é do modo do estado. Na hidratação o celular começa como
 * computador, porque o servidor não sabe a largura.
 */
export function chromeFramed(measure: ChromeMeasure | null, drawerMode: boolean): boolean {
  return measure !== null && measure.drawerMode === drawerMode;
}

export interface ShellLayout {
  /** Janela estreita: os painéis viram a gaveta inferior. */
  drawerMode: boolean;
  /** Painéis laterais à mostra (só fora da gaveta). */
  panelsOpen: boolean;
  /** Gaveta aberta (só no modo gaveta). */
  drawerOpen: boolean;
}

/** As faixas do canvas cobertas pela interface no estado dado. */
export function stageInsets(sizes: ChromeSizes, layout: ShellLayout): StageInsets {
  const top = sizes.header + sizes.notice;
  if (layout.drawerMode) {
    const drawer = layout.drawerOpen ? sizes.drawerOpen : sizes.drawerPeek;
    return { top, right: 0, bottom: drawer, left: 0 };
  }
  const sides = layout.panelsOpen;
  return {
    top,
    right: sides ? sizes.rightPanel : 0,
    bottom: 0,
    left: sides ? sizes.leftPanel : 0,
  };
}

/** Menor fração do canvas que o espaço livre ocupa, mesmo numa janela apertada. */
const MIN_FREE_SHARE = 0.25;

/** Tamanho do canvas, em px. */
export interface StageSize {
  width: number;
  height: number;
}

/** O retângulo livre do canvas, em px; nunca menor que um quarto de cada lado. */
export function freeArea(size: StageSize, insets: StageInsets) {
  const horizontal = freeSpan(size.width, insets.left, insets.right);
  const vertical = freeSpan(size.height, insets.top, insets.bottom);
  return {
    width: horizontal.length,
    height: vertical.length,
    centerX: horizontal.center,
    centerY: vertical.center,
  };
}

/** O trecho livre entre as faixas das pontas; abaixo de `MIN_FREE_SHARE`, cresce por baixo da faixa mais larga. */
function freeSpan(length: number, start: number, end: number): { length: number; center: number } {
  const free = length - start - end;
  const least = length * MIN_FREE_SHARE;
  if (free >= least) {
    return { length: free, center: start + free / 2 };
  }
  const center = start >= end ? length - end - least / 2 : start + least / 2;
  return { length: least, center: Math.min(Math.max(center, least / 2), length - least / 2) };
}

/** As faixas cobertas e, quando um painel abre ou fecha, como andar até o novo enquadramento; sem `motion`, direto. */
export interface StageFrame {
  insets: StageInsets;
  /** Um objeto novo a cada abrir ou fechar: é a troca que pede a transição. */
  motion: MotionTiming | null;
}

/** Palco sem interface por cima (link público, card): a cena no centro do canvas. */
export const FULL_STAGE: StageFrame = { insets: NO_INSETS, motion: null };
