/**
 * Tema do site, independente do dia/noite da cena. Sem escolha salva, o CSS segue o sistema; com escolha, o script
 * do `<head>` (THEME_SCRIPT) lê o `localStorage` e põe `data-theme` no `<html>` antes da primeira pintura.
 */
const THEMES = ["claro", "escuro"] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_STORAGE_KEY = "setupscape:tema";

/** Inline no `<head>`: roda antes de pintar e só aceita um dos temas; sem `localStorage`, segue o sistema. */
export const THEME_SCRIPT =
  `try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});` +
  `if(${JSON.stringify(THEMES)}.indexOf(t)>=0)document.documentElement.dataset.theme=t}catch(e){}`;

/** A media query do sistema que o CSS usa quando não há escolha salva. */
export const SYSTEM_DARK_QUERY = "(prefers-color-scheme: dark)";

/** Valor guardado (ou do atributo) como tema; null se ausente ou inválido. */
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
