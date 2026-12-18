import type { Ref } from "react";
import { Button } from "@/components/ui/Button";
import { BACKSLASH_SHORTCUT } from "@/lib/ui/shortcuts";
import styles from "./SetupPageShell.module.css";

/** Nome do painel das peças: o título dele e o rótulo do botão e da alça que o abrem. */
export const SETUP_PANEL_TITLE = "Peças do setup";

/** A dica do botão: diz o que o clique faz. */
export function partsToggleTitle(open: boolean): string {
  return `${open ? "Esconder" : "Mostrar"} as peças do setup (${BACKSLASH_SHORTCUT})`;
}

/**
 * "Peças do setup" e, depois, quantas são, na mono e apagada: o rótulo do
 * botão do cabeçalho e o da alça da gaveta. O leitor de tela lê os dois
 * juntos ("Peças do setup 12").
 */
export function PartsLabel({ count }: { count: number }) {
  return (
    <>
      {SETUP_PANEL_TITLE} <span className={styles.count}>{count}</span>
    </>
  );
}

interface PartsToggleProps {
  /** Quantas peças a lista tem (`partsCount`). */
  count: number;
  /** O painel à mostra. */
  expanded: boolean;
  /** Id do painel que o botão mostra e esconde. */
  controls: string;
  onToggle: () => void;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * O botão do cabeçalho da página do setup, logo depois do nome do site, que
 * mostra e esconde o painel "Peças do setup" no computador: fantasma, com o
 * ícone do painel lateral, o rótulo e a contagem, para dizer o que abre sem
 * disputar com a cena. Aberto, fica aceso. O atalho `\` vai na dica e no
 * `aria-keyshortcuts`.
 */
export function PartsToggle({ count, expanded, controls, onToggle, className, ref }: PartsToggleProps) {
  return (
    <Button
      ref={ref}
      variant="ghost"
      icon={<SidePanelIcon />}
      className={[styles.partsToggle, className].filter(Boolean).join(" ")}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-keyshortcuts={BACKSLASH_SHORTCUT}
      title={partsToggleTitle(expanded)}
      onClick={onToggle}
    >
      <PartsLabel count={count} />
    </Button>
  );
}

/** Um quadro com a coluna da esquerda: o painel que abre ao lado da cena. */
function SidePanelIcon() {
  return (
    <svg
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M9.5 4.5v15" />
    </svg>
  );
}
