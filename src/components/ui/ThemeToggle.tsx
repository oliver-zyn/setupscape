"use client";

import {
  SYSTEM_DARK_QUERY,
  THEME_STORAGE_KEY,
  oppositeTheme,
  parseTheme,
  resolveTheme,
  themeAnnouncement,
} from "@/lib/theme/theme";
import { buttonClassName } from "./Button";
import styles from "./ThemeToggle.module.css";

/** Região que anuncia a troca para o leitor de tela; vazia na carga. */
export const THEME_STATUS_ID = "anuncio-do-tema";

/** Troca o tema na hora e guarda no navegador; o anúncio vai direto no texto da região, sem re-renderizar. */
function toggleTheme() {
  const root = document.documentElement;
  const current = resolveTheme(
    parseTheme(root.dataset.theme),
    window.matchMedia(SYSTEM_DARK_QUERY).matches,
  );
  const next = oppositeTheme(current);
  root.dataset.theme = next;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Sem armazenamento (navegação privada, cota cheia): o tema vale até sair da página.
  }
  const status = document.getElementById(THEME_STATUS_ID);
  if (status) {
    status.textContent = themeAnnouncement(next);
  }
}

/**
 * Botão de ícone do cabeçalho. O ícone e o nome de cada tema vêm do CSS, para o HTML do servidor sair certo
 * mesmo com o tema do sistema; por isso o nome fica em texto escondido, e não no `aria-label`.
 */
export function ThemeToggle() {
  return (
    <>
      <button
        type="button"
        className={buttonClassName({ variant: "ghost", iconOnly: true })}
        onClick={toggleTheme}
      >
        <svg className={styles.ifLight} {...ICON_PROPS}>
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
        </svg>
        <svg className={styles.ifDark} {...ICON_PROPS}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
        </svg>
        <span className={`visually-hidden ${styles.ifLight}`}>Ativar tema escuro</span>
        <span className={`visually-hidden ${styles.ifDark}`}>Ativar tema claro</span>
      </button>
      <span id={THEME_STATUS_ID} role="status" aria-live="polite" className="visually-hidden" />
    </>
  );
}

const ICON_PROPS = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
} as const;
