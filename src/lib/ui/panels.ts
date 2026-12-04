/**
 * Painéis do editor sobre o palco: mostrar ou esconder os dois de uma vez,
 * pelo botão de menu do cabeçalho ou pelo atalho `\`. A escolha fica num
 * cookie, que a página lê no servidor: a primeira pintura já sai com os
 * painéis no lugar certo, sem piscar nem pular.
 */
export const PANELS_STATES = ["abertos", "escondidos"] as const;
export type PanelsState = (typeof PANELS_STATES)[number];

/** Sem escolha salva, os painéis aparecem: é neles que se monta o setup. */
export const DEFAULT_PANELS_STATE: PanelsState = "abertos";

export const PANELS_COOKIE_NAME = "setupscape_paineis";

/** Um ano, como o tema: é só uma preferência de visual. */
export const PANELS_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** Tecla do atalho (`KeyboardEvent.key`), a mesma do `aria-keyshortcuts`. */
export const PANELS_SHORTCUT = "\\";

/** Valor do cookie como estado; ausente ou inválido dá o padrão. */
export function parsePanelsState(value: string | null | undefined): PanelsState {
  return PANELS_STATES.find((state) => state === value) ?? DEFAULT_PANELS_STATE;
}

export function panelsStateOf(open: boolean): PanelsState {
  return open ? "abertos" : "escondidos";
}

/**
 * Linha para `document.cookie`. Sem HttpOnly de propósito: o botão grava no
 * navegador e o servidor lê no próximo carregamento. Secure em HTTPS.
 */
export function panelsCookie(state: PanelsState, options: { secure: boolean }): string {
  const parts = [
    `${PANELS_COOKIE_NAME}=${state}`,
    "Path=/",
    `Max-Age=${PANELS_COOKIE_MAX_AGE_SECONDS}`,
    "SameSite=Lax",
  ];
  if (options.secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

/** Nome do botão de menu: diz o que o clique faz. */
export function panelsToggleLabel(open: boolean): string {
  return open ? "Esconder painéis" : "Mostrar painéis";
}

/** Nome da alça da gaveta do celular. */
export function drawerHandleLabel(open: boolean): string {
  return open ? "Recolher painel" : "Abrir painel";
}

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
 * O `\` sozinho mostra ou esconde os painéis. Não vale com Ctrl, Cmd ou Alt
 * (atalhos do navegador e do sistema), em evento já tratado nem com o foco
 * num campo de texto, onde a tecla escreve.
 */
export function isPanelsShortcut(event: ShortcutEvent): boolean {
  return (
    event.key === PANELS_SHORTCUT &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !event.defaultPrevented &&
    !isTextEntry(event.target)
  );
}
