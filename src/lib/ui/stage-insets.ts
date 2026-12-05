import type { MotionTiming } from "./motion-tokens";

/**
 * O palco do editor é a janela inteira e a interface fica por cima, nas
 * bordas: cabeçalho e aviso em cima, painéis nos lados (ou a gaveta embaixo,
 * no celular) e o rodapé na base. As faixas cobertas, em px do canvas, dizem
 * à câmera onde fica o espaço livre para centrar o setup.
 */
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
  footer: number;
  leftPanel: number;
  rightPanel: number;
  /** Coluna do seletor de peça, ao lado do painel de peças; 0 onde não há coluna. */
  picker: number;
  /** Gaveta recolhida: só a alça e as abas. */
  drawerPeek: number;
  /** Gaveta aberta. */
  drawerOpen: number;
}

export const NO_CHROME: ChromeSizes = {
  header: 0,
  notice: 0,
  footer: 0,
  leftPanel: 0,
  rightPanel: 0,
  picker: 0,
  drawerPeek: 0,
  drawerOpen: 0,
};

/**
 * Uma medida da interface e o modo em que o CSS a desenhou (gaveta ou
 * painéis, pela media query), que pode ainda não ser o do estado da casca.
 */
export interface ChromeMeasure {
  sizes: ChromeSizes;
  drawerMode: boolean;
}

/**
 * A câmera já pode enquadrar: há medida e ela é do modo do estado. Na
 * hidratação o celular começa como computador (o servidor não sabe a
 * largura): a medida da gaveta só vale quando o estado também for gaveta.
 */
export function chromeFramed(measure: ChromeMeasure | null, drawerMode: boolean): boolean {
  return measure !== null && measure.drawerMode === drawerMode;
}

/** Como a interface está agora. */
export interface ShellLayout {
  /** Janela estreita: os painéis viram a gaveta inferior. */
  drawerMode: boolean;
  /** Painéis laterais à mostra (só fora da gaveta). */
  panelsOpen: boolean;
  /** Gaveta aberta (só no modo gaveta). */
  drawerOpen: boolean;
  /** Um seletor de peça aberto na coluna ao lado do painel de peças (só no editor). */
  pickerOpen?: boolean;
}

/**
 * A coluna do seletor de peça tira espaço do palco: no computador, com os
 * painéis à mostra e um seletor aberto. No celular, o seletor ocupa a própria
 * gaveta, que já entra na conta pela altura dela.
 */
export function pickerColumnShown(layout: ShellLayout): boolean {
  return !layout.drawerMode && layout.panelsOpen && layout.pickerOpen === true;
}

/** As faixas do canvas cobertas pela interface no estado dado. */
export function stageInsets(sizes: ChromeSizes, layout: ShellLayout): StageInsets {
  const top = sizes.header + sizes.notice;
  if (layout.drawerMode) {
    const drawer = layout.drawerOpen ? sizes.drawerOpen : sizes.drawerPeek;
    return { top, right: 0, bottom: drawer + sizes.footer, left: 0 };
  }
  const sides = layout.panelsOpen;
  const picker = pickerColumnShown(layout) ? sizes.picker : 0;
  return {
    top,
    right: sides ? sizes.rightPanel : 0,
    bottom: sizes.footer,
    left: sides ? sizes.leftPanel + picker : 0,
  };
}

/**
 * A coluna do seletor abriu ou fechou com os painéis parados: a câmera
 * recentra no passo da coluna. Se os painéis abriram ou fecharam junto (um
 * marcador da cena com os painéis escondidos, esconder os painéis com o
 * seletor aberto), a transição é a deles; no celular, a coluna não muda o
 * palco. Sem troca, `null`.
 */
export function pickerColumnChange(before: ShellLayout, after: ShellLayout): "abriu" | "fechou" | null {
  if (before.drawerMode !== after.drawerMode || before.panelsOpen !== after.panelsOpen) {
    return null;
  }
  const was = pickerColumnShown(before);
  const is = pickerColumnShown(after);
  if (was === is) {
    return null;
  }
  return is ? "abriu" : "fechou";
}

export function sameInsets(a: StageInsets, b: StageInsets): boolean {
  return a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left;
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

/**
 * O trecho livre de um lado do canvas, entre as faixas das duas pontas. Se
 * sobrar menos que `MIN_FREE_SHARE` (a coluna do seletor numa janela
 * estreita), ele cresce até esse mínimo por baixo da faixa mais larga e fica
 * encostado na mais estreita, sem sair do canvas.
 */
function freeSpan(length: number, start: number, end: number): { length: number; center: number } {
  const free = length - start - end;
  const least = length * MIN_FREE_SHARE;
  if (free >= least) {
    return { length: free, center: start + free / 2 };
  }
  const center = start >= end ? length - end - least / 2 : start + least / 2;
  return { length: least, center: Math.min(Math.max(center, least / 2), length - least / 2) };
}

/**
 * O que a câmera do editor precisa saber da interface: as faixas cobertas e,
 * quando elas mudam porque um painel abriu ou fechou, como andar até o novo
 * enquadramento. Sem `motion`, a câmera vai direto (redimensionar a janela,
 * menos movimento, qualidade Baixa).
 */
export interface StageFrame {
  insets: StageInsets;
  /** Um objeto novo a cada abrir ou fechar: é a troca que pede a transição. */
  motion: MotionTiming | null;
}

/** Palco sem interface por cima (link público, card): a cena no centro do canvas. */
export const FULL_STAGE: StageFrame = { insets: NO_INSETS, motion: null };
