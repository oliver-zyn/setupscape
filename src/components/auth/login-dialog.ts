/** O comportamento do diálogo de login, fora do React e do DOM para ser testado. */

/** O pedaço do `<dialog>` nativo que o diálogo usa. */
export interface ModalDialog {
  readonly open: boolean;
  showModal(): void;
  close(): void;
}

export interface Focusable {
  focus(): void;
}

/** O que importa de um clique no link "Entrar". */
export interface LinkClick {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}

/** Só o clique comum (botão principal, sem tecla) abre o diálogo; com tecla ou botão do meio, o link segue. */
export function opensInPlace(click: LinkClick): boolean {
  return (
    !click.defaultPrevented &&
    click.button === 0 &&
    !click.metaKey &&
    !click.ctrlKey &&
    !click.shiftKey &&
    !click.altKey
  );
}

/** Abre como modal (o resto da página fica inerte) e põe o foco no campo. */
export function openDialog(dialog: ModalDialog, field: Focusable | null): void {
  if (!dialog.open) dialog.showModal();
  field?.focus();
}

/** Fecha e devolve o foco a quem abriu. */
export function closeDialog(dialog: ModalDialog, trigger: Focusable | null): void {
  if (dialog.open) dialog.close();
  trigger?.focus();
}

export type DialogKeyAction<T> = { type: "close" } | { type: "focus"; target: T };

/** Esc fecha; Tab no último controle volta ao primeiro e Shift+Tab no primeiro vai ao último; senão, null. */
export function dialogKeyAction<T>(
  key: { key: string; shiftKey: boolean },
  focusables: readonly T[],
  active: unknown,
): DialogKeyAction<T> | null {
  if (key.key === "Escape") return { type: "close" };
  if (key.key !== "Tab") return null;
  const first = focusables[0];
  const last = focusables.at(-1);
  if (first === undefined || last === undefined) return null;
  const index = focusables.findIndex((item) => item === active);
  if (key.shiftKey) return index <= 0 ? { type: "focus", target: last } : null;
  return index === -1 || index === focusables.length - 1 ? { type: "focus", target: first } : null;
}

/** Clique no véu: alvo e começo do toque no próprio `<dialog>` (soltar fora depois de selecionar não fecha). */
export function isBackdropClick(
  click: { target: unknown; currentTarget: unknown },
  pressStartedOnBackdrop: boolean,
): boolean {
  return pressStartedOnBackdrop && click.target === click.currentTarget;
}

/** Caminho atual (com a busca) para voltar depois do login. */
export function currentPath(pathname: string, search: string): string {
  return search ? `${pathname}?${search}` : pathname;
}
