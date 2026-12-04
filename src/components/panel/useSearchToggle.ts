"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Abre e fecha a busca de um cartão. Ao fechar (cancelar, Esc ou depois de
 * escolher), o foco volta ao botão que abre a busca; ao abrir, a própria
 * busca foca o campo de texto.
 */
export function useSearchToggle() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (!open && restoreFocus.current) {
      restoreFocus.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  return {
    open,
    triggerRef,
    openSearch: () => setOpen(true),
    closeSearch: () => {
      restoreFocus.current = true;
      setOpen(false);
    },
  };
}
