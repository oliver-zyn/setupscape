"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/Button";
import {
  SHARE_CARD_FORMAT_IDS,
  SHARE_CARD_FORMATS,
  type ShareCardFormatId,
} from "@/lib/share-card/formats";
import { menuKeyResult, openingForKey, openingIndex, type MenuOpening } from "./menu-navigation";
import styles from "./ShareActions.module.css";

/** Nome de cada formato no menu; a medida do PNG vai ao lado, na mono. */
export const SHARE_CARD_FORMAT_LABELS: Readonly<Record<ShareCardFormatId, string>> = {
  story: "Story",
  feed: "Feed",
};

const LABELS = SHARE_CARD_FORMAT_IDS.map((format) => SHARE_CARD_FORMAT_LABELS[format]);

interface ShareCardMenuProps {
  /** A captura da cena existe: sem ela, os itens ficam desativados e `hint` diz por quê. */
  ready: boolean;
  /** O que o card traz ou por que ainda não dá (`cardHint`): a descrição do menu. */
  hint: string;
  /** Formato sendo gerado agora, ou null: o botão fica ocupado ("Gerando…"). */
  busy: ShareCardFormatId | null;
  onChoose: (format: ShareCardFormatId) => void;
}

/**
 * "Baixar card": um botão que abre o menu com Story e Feed (padrão de menu
 * da WAI-ARIA, teclado em `menu-navigation`). Abrir põe o foco no primeiro
 * item (ou no último, pela seta para cima); escolher, Esc ou clicar fora
 * fecha, e o foco volta ao botão quando estava no menu.
 */
export function ShareCardMenu({ ready, hint, busy, onChoose }: ShareCardMenuProps) {
  const [open, setOpen] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const triggerId = useId();
  const menuId = useId();
  const hintId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) {
      return;
    }
    itemRefs.current[focusIndex]?.focus();
  }, [open, focusIndex]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function closeOnOutside(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", closeOnOutside);
    return () => document.removeEventListener("pointerdown", closeOnOutside);
  }, [open]);

  function show(opening: MenuOpening) {
    setFocusIndex(openingIndex(opening, LABELS.length));
    setOpen(true);
  }

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const opening = openingForKey(event.key);
    if (opening === null || busy !== null) {
      return;
    }
    event.preventDefault();
    show(opening);
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    const current = itemRefs.current.findIndex((item) => item === document.activeElement);
    const result = menuKeyResult(event.key, Math.max(0, current), LABELS);
    if (result.kind === "none") {
      return;
    }
    if (result.kind === "focus") {
      event.preventDefault();
      setFocusIndex(result.index);
      itemRefs.current[result.index]?.focus();
      return;
    }
    // Tab segue a ordem da página a partir do botão; Esc devolve o foco a ele.
    if (result.returnFocus) {
      event.preventDefault();
    }
    close(true);
  }

  function choose(format: ShareCardFormatId) {
    if (!ready) {
      return;
    }
    close(true);
    onChoose(format);
  }

  return (
    <div ref={rootRef} className={styles.menuRoot}>
      <Button
        ref={triggerRef}
        id={triggerId}
        variant="secondary"
        size="compact"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        loading={busy !== null}
        loadingText="Gerando…"
        onClick={() => (open ? close(false) : show("first"))}
        onKeyDown={onTriggerKeyDown}
      >
        Baixar card
        <span className={styles.chevron} aria-hidden="true">
          <ChevronIcon />
        </span>
      </Button>
      <div className={styles.menu} hidden={!open}>
        <ul
          id={menuId}
          role="menu"
          aria-labelledby={triggerId}
          aria-describedby={hintId}
          className={styles.menuList}
          onKeyDown={onMenuKeyDown}
        >
          {SHARE_CARD_FORMAT_IDS.map((format, index) => {
            const { width, height } = SHARE_CARD_FORMATS[format];
            return (
              <li key={format} role="none">
                <button
                  ref={(element) => {
                    itemRefs.current[index] = element;
                  }}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={styles.menuItem}
                  aria-disabled={!ready || undefined}
                  onClick={() => choose(format)}
                >
                  <span>{SHARE_CARD_FORMAT_LABELS[format]}</span>
                  <span className={styles.measure}>
                    {width} × {height}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p id={hintId} className={styles.menuHint}>
          {hint}
        </p>
      </div>
    </div>
  );
}

function ChevronIcon() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
