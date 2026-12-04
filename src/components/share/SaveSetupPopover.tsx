"use client";

import { useEffect, useId, useRef, useState } from "react";
import { SaveSetupBar } from "./SaveSetupBar";
import styles from "./SaveSetupPopover.module.css";
import shareStyles from "./share.module.css";

interface SaveSetupPopoverProps {
  /** Com sessão o setup fica na conta; sem sessão, o link expira em 7 dias. */
  signedIn: boolean;
}

/**
 * "Salvar e compartilhar" no cabeçalho do editor: abre um popover com o
 * título opcional, o aviso de expiração e o botão que cria o link. Ao abrir,
 * o foco vai para o campo; Esc fecha e devolve o foco ao botão; clicar fora
 * fecha. Fechado, o formulário continua montado: o título digitado fica.
 */
export function SaveSetupPopover({ signedIn }: SaveSetupPopoverProps) {
  const [open, setOpen] = useState(false);
  const popoverId = useId();
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    popoverRef.current?.querySelector("input")?.focus();
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return;
      }
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
    function closeOnOutside(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOnOutside);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOnOutside);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        ref={triggerRef}
        type="button"
        className={`${shareStyles.primaryButton} ${styles.trigger}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setOpen((current) => !current)}
      >
        {/* Um texto só: num item de flex, o espaço do começo do "e compartilhar" sumiria. */}
        <span>
          Salvar<span className={styles.rest}> e compartilhar</span>
        </span>
      </button>
      <div
        ref={popoverRef}
        id={popoverId}
        role="dialog"
        aria-labelledby={titleId}
        className={styles.popover}
        hidden={!open}
      >
        <h2 id={titleId} className={styles.title}>
          Salvar e compartilhar
        </h2>
        <SaveSetupBar signedIn={signedIn} />
      </div>
    </div>
  );
}
