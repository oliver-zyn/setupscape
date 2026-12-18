import { keyBelongsElsewhere, type ShortcutEvent } from "./shortcuts";

/** Atalhos da cena: `V` alterna a vista e `L`, a luz; as letras são as do `aria-keyshortcuts` dos grupos. */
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

/** Qual atalho a tecla aciona, ou `null`: só a letra sozinha (Caps Lock vale), fora de campo de texto e diálogo. */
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
