/**
 * Tema do site (claro ou escuro), independente do dia/noite da cena 3D.
 * Sem escolha salva, o CSS segue o sistema (`prefers-color-scheme`); com
 * escolha, o layout lê o cookie no servidor e põe `data-theme` no `<html>`,
 * então a primeira pintura já sai no tema certo.
 */
export const THEMES = ["claro", "escuro"] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_COOKIE_NAME = "setupscape_tema";

/** Um ano: é só uma preferência de visual, sem nada pessoal. */
export const THEME_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** A media query do sistema que o CSS usa quando não há escolha salva. */
export const SYSTEM_DARK_QUERY = "(prefers-color-scheme: dark)";

/** Valor do cookie (ou do atributo) como tema; null se ausente ou inválido. */
export function parseTheme(value: string | null | undefined): Theme | null {
  return THEMES.find((theme) => theme === value) ?? null;
}

/** O tema na tela: o escolhido, ou o do sistema quando não há escolha. */
export function resolveTheme(chosen: Theme | null, systemPrefersDark: boolean): Theme {
  if (chosen !== null) {
    return chosen;
  }
  return systemPrefersDark ? "escuro" : "claro";
}

export function oppositeTheme(theme: Theme): Theme {
  return theme === "claro" ? "escuro" : "claro";
}

/** O que o leitor de tela ouve depois do clique no botão de tema. */
export function themeAnnouncement(theme: Theme): string {
  return theme === "claro" ? "Tema claro ativado" : "Tema escuro ativado";
}

/**
 * Linha para `document.cookie`. Sem HttpOnly de propósito: o botão grava no
 * navegador e o servidor lê no próximo carregamento. Secure quando a página
 * está em HTTPS.
 */
export function themeCookie(theme: Theme, options: { secure: boolean }): string {
  const parts = [
    `${THEME_COOKIE_NAME}=${theme}`,
    "Path=/",
    `Max-Age=${THEME_COOKIE_MAX_AGE_SECONDS}`,
    "SameSite=Lax",
  ];
  if (options.secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}
