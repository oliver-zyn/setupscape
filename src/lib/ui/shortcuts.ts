/**
 * Os atalhos de tecla única das cascas: quando a tecla é da página e quando
 * é de outro lugar (um campo de texto, um diálogo aberto).
 */

/** Tecla do atalho `\\` (`KeyboardEvent.key`), a mesma do `aria-keyshortcuts`. */
export const BACKSLASH_SHORTCUT = "\\";

/** O que o atalho lê do evento de teclado e do elemento com o foco. */
export interface ShortcutEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
  /** No navegador, o `EventTarget` do evento; nos testes, um objeto com os campos. */
  target: EventTarget | ShortcutTarget | null;
}

export interface ShortcutTarget {
  tagName?: string;
  /** `type` do `<input>`. */
  type?: string;
  isContentEditable?: boolean;
  /** `Element.closest`: se o alvo está dentro de um diálogo. */
  closest?(selectors: string): unknown;
  /** O documento do alvo: se há um diálogo modal aberto na página. */
  ownerDocument?: { querySelector(selectors: string): unknown } | null;
}

/** Tipos de `<input>` que não recebem texto: neles o `\` vale como atalho. */
const NON_TEXT_INPUTS = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/** O foco está num lugar onde a tecla escreve: campo, área de texto, lista ou texto editável. */
export function isTextEntry(target: EventTarget | ShortcutTarget | null): boolean {
  if (!target) {
    return false;
  }
  // Os campos que importam são opcionais: o que não for elemento não tem nenhum.
  const element = target as ShortcutTarget;
  if (element.isContentEditable) {
    return true;
  }
  const tag = element.tagName?.toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  return tag === "INPUT" && !NON_TEXT_INPUTS.has((element.type ?? "text").toLowerCase());
}

/**
 * Diálogo do site: o `<dialog>` (login) e o popover com `role="dialog"`
 * (salvar). A folha do celular também tem `role="dialog"`, mas não é modal e
 * é escopo dos atalhos (`data-shortcut-scope`, como o cartão do computador):
 * com o foco nela, os atalhos valem.
 */
export const DIALOG_SELECTOR = 'dialog:not([data-shortcut-scope]), [role="dialog"]:not([data-shortcut-scope])';

/**
 * Um diálogo está com o teclado: o alvo do evento está dentro de um, ou há um
 * `<dialog>` modal aberto na página (o foco pode ter caído no body). A página
 * por trás não reage a atalhos enquanto isso.
 */
export function isDialogActive(target: EventTarget | ShortcutTarget | null): boolean {
  if (!target) {
    return false;
  }
  const element = target as ShortcutTarget;
  if (typeof element.closest === "function" && element.closest(DIALOG_SELECTOR)) {
    return true;
  }
  return Boolean(element.ownerDocument?.querySelector("dialog:modal"));
}

/**
 * A tecla não é da página: escreve num campo de texto ou vai para um diálogo
 * aberto. É a regra de todos os atalhos de letra única (`\`, `V`, `L`).
 */
export function keyBelongsElsewhere(target: EventTarget | ShortcutTarget | null): boolean {
  return isTextEntry(target) || isDialogActive(target);
}

/**
 * O `\` sozinho: no editor, entra e sai do modo de visualização; na página
 * do setup, mostra e esconde o painel. Não vale com Ctrl, Cmd ou Alt
 * (atalhos do navegador e do sistema), em evento já tratado, com o foco num
 * campo de texto, onde a tecla escreve, nem com um diálogo aberto.
 */
export function isBackslashShortcut(event: ShortcutEvent): boolean {
  return (
    event.key === BACKSLASH_SHORTCUT &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !event.defaultPrevented &&
    !keyBelongsElsewhere(event.target)
  );
}
