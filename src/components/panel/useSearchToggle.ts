"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Abre e fecha a busca de um cartão e cuida do foco. Ao abrir, a própria
 * busca foca o campo (`fieldRef`). Ao fechar (cancelar, Esc ou depois de
 * escolher) e depois de remover, o foco vai para o botão que abre a busca ou,
 * com a busca ainda aberta, para o campo dela.
 *
 * O foco só se move depois que o React aplica a mudança: assim o leitor de
 * tela já anuncia o botão com o texto novo ("Escolher" em vez de "Trocar").
 */
export function useSearchToggle() {
  const [open, setOpen] = useState(false);
  /** Cada pedido de foco é um número novo: o efeito roda depois do render. */
  const [focusRequest, setFocusRequest] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusRequest === 0) return;
    (triggerRef.current ?? fieldRef.current)?.focus();
  }, [focusRequest]);

  const focusAfterChange = () => setFocusRequest((count) => count + 1);

  return {
    open,
    triggerRef,
    fieldRef,
    openSearch: () => setOpen(true),
    closeSearch: () => {
      setOpen(false);
      focusAfterChange();
    },
    /** Depois de remover uma peça: foca quando a tela já mudou. */
    focusAfterChange,
  };
}
