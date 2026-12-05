/**
 * O comportamento do diálogo de login, separado do React e do DOM para ser
 * testado: abrir sem navegar, foco preso dentro, Esc e o véu fecham e o foco
 * volta para o "Entrar".
 */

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

/**
 * Clique comum (botão principal, sem tecla) abre o diálogo em vez de navegar.
 * Com Ctrl, Cmd, Shift, Alt ou o botão do meio, o link segue para /entrar
 * como sempre (nova aba, nova janela).
 */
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

/**
 * O que fazer com uma tecla dentro do diálogo: Esc fecha; Tab no último
 * controle volta ao primeiro, e Shift+Tab no primeiro vai ao último (o foco
 * não sai para a barra do navegador). Nos outros casos, nada (null): o
 * navegador cuida.
 */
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

/**
 * Clique no véu: o alvo é o próprio `<dialog>` (o conteúdo o preenche
 * inteiro, então dentro dele o alvo é sempre um filho) e o toque começou
 * nele. Quem seleciona o texto do campo e solta fora não fecha o diálogo.
 */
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
