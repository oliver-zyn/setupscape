"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./UndoNotice.module.css";

/** Quanto o aviso fica, sem o ponteiro nem o foco nele. */
const NOTICE_MS = 6000;

export interface UndoMessage {
  /** Um número novo a cada aviso: o mesmo texto de novo também reinicia o tempo. */
  id: number;
  text: string;
  /** Desfaz o que o aviso conta; sem ele, o aviso é só texto. */
  undo: (() => void) | null;
}

interface UndoNoticeProps {
  message: UndoMessage | null;
  onDismiss: () => void;
}

/**
 * O aviso curto embaixo, depois de trocar a cena inteira ("Neon aplicado."),
 * com "Desfazer". Some sozinho, mas não enquanto o ponteiro ou o foco
 * estiverem nele (dá tempo de chegar ao botão pelo teclado). A região de
 * status fica sempre na página: o leitor de tela ouve cada aviso novo.
 */
export function UndoNotice({ message, onDismiss }: UndoNoticeProps) {
  const [held, setHeld] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (message === null || held) return;
    const timer = window.setTimeout(onDismiss, NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [message, held, onDismiss]);

  return (
    <div
      ref={box}
      role="status"
      className={styles.notice}
      data-open={message !== null ? "" : undefined}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!box.current?.contains(event.relatedTarget as Node | null)) setHeld(false);
      }}
    >
      {message && (
        <>
          <span>{message.text}</span>
          {message.undo && (
            <button
              type="button"
              className={styles.undo}
              onClick={() => {
                message.undo?.();
                setHeld(false);
                onDismiss();
              }}
            >
              Desfazer
            </button>
          )}
        </>
      )}
    </div>
  );
}
