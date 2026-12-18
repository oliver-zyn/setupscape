import type { Ref } from "react";
import { Button } from "@/components/ui/Button";
import { BACKSLASH_SHORTCUT } from "@/lib/ui/shortcuts";
import styles from "./SetupPageShell.module.css";

/** Nome do painel das peças: o título dele e o rótulo do botão e da alça que o abrem. */
export const SETUP_PANEL_TITLE = "Peças do setup";

/** A dica do botão: diz o que o clique faz. */
function partsToggleTitle(open: boolean): string {
  return `${open ? "Esconder" : "Mostrar"} as peças do setup (${BACKSLASH_SHORTCUT})`;
}

/** "Peças do setup" e a contagem, na mono e apagada; o leitor de tela lê junto ("Peças do setup 12"). */
export function PartsLabel({ count }: { count: number }) {
  return (
    <>
      {SETUP_PANEL_TITLE} <span className={styles.count}>{count}</span>
    </>
  );
}

interface PartsToggleProps {
  count: number;
  expanded: boolean;
  controls: string;
  onToggle: () => void;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
}

/** O botão do cabeçalho que mostra e esconde o painel "Peças do setup" no computador; aceso quando aberto. */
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
