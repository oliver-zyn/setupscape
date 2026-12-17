import { keyBelongsElsewhere, type ShortcutEvent } from "./shortcuts";

/**
 * Atalhos da cena no editor: `V` alterna a vista (Frente e 3/4) e `L`, a luz
 * (Dia e Noite). Valem com ou sem os painéis à mostra; com eles escondidos,
 * são o caminho mais curto para os dois controles. As letras são as do
 * `aria-keyshortcuts` e do `title` dos grupos.
 */
export const VIEW_SHORTCUT = "V";
export const LIGHTING_SHORTCUT = "L";

export type SceneShortcut = "vista" | "luz";

const SHORTCUTS: ReadonlyMap<string, SceneShortcut> = new Map([
  [VIEW_SHORTCUT.toLowerCase(), "vista"],
  [LIGHTING_SHORTCUT.toLowerCase(), "luz"],
]);

export interface SceneShortcutEvent extends ShortcutEvent {
  shiftKey: boolean;
  /** Tecla segurada: o atalho vale uma vez por toque, não fica alternando. */
  repeat: boolean;
}

/**
 * Qual atalho da cena a tecla aciona, ou `null`. A letra sozinha (com o Caps
 * Lock ligado também): com Shift, Ctrl, Cmd ou Alt ela é de outro atalho; num
 * campo de texto ela escreve; com um diálogo aberto ela é dele; em evento já
 * tratado ou tecla segurada, nada.
 */
export function sceneShortcutOf(event: SceneShortcutEvent): SceneShortcut | null {
  if (
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey ||
    event.repeat ||
    event.defaultPrevented ||
    keyBelongsElsewhere(event.target)
  ) {
    return null;
  }
  return SHORTCUTS.get(event.key.toLowerCase()) ?? null;
}

/** A opção seguinte da lista, voltando ao começo depois da última: duas opções se alternam. */
export function nextOption<T>(options: readonly T[], current: T): T {
  const index = options.indexOf(current);
  return options[(index + 1) % options.length] ?? current;
}
