import type { Ref } from "react";
import { Button } from "@/components/ui/Button";
import { BACKSLASH_SHORTCUT } from "@/lib/ui/shortcuts";

interface PanelsToggleProps {
  /** Painéis (ou a gaveta, no celular) à mostra. */
  expanded: boolean;
  /** Ids dos painéis que o botão mostra e esconde. */
  controls: string;
  onToggle: () => void;
  ref?: Ref<HTMLButtonElement>;
}

/** Nome do botão de menu: diz o que o clique faz. */
export function panelsToggleLabel(open: boolean): string {
  return open ? "Esconder painéis" : "Mostrar painéis";
}

/**
 * Botão de menu do cabeçalho da página do setup, à esquerda do nome do
 * site: mostra e esconde o painel das peças (no celular, abre e recolhe a
 * gaveta). O atalho `\` vai no tooltip e no `aria-keyshortcuts`.
 */
export function PanelsToggle({ expanded, controls, onToggle, ref }: PanelsToggleProps) {
  const label = panelsToggleLabel(expanded);
  return (
    <Button
      ref={ref}
      variant="ghost"
      icon={<MenuIcon />}
      aria-label={label}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-keyshortcuts={BACKSLASH_SHORTCUT}
      title={`${label} (${BACKSLASH_SHORTCUT})`}
      onClick={onToggle}
    />
  );
}

function MenuIcon() {
  return (
    <svg
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}
