"use client";

import { useEffect, useState } from "react";
import { COPY_MESSAGE_MS, copyAnnouncement, type CopyStatus } from "@/lib/copy-feedback";

interface CopyState {
  status: CopyStatus;
  /** Conta os cliques: cada um reinicia o tempo do aviso e o anuncia de novo. */
  attempt: number;
}

/**
 * Copia texto para a área de transferência e devolve o estado e o aviso da
 * região `role="status"`. Cada clique, mesmo antes do aviso anterior sumir,
 * reinicia o tempo e muda o texto (veja `copyAnnouncement`).
 */
export function useCopyFeedback(messages: Readonly<Record<CopyStatus, string>>) {
  const [state, setState] = useState<CopyState>({ status: "idle", attempt: 0 });

  useEffect(() => {
    if (state.status === "idle") return;
    const timer = setTimeout(
      () => setState((current) => ({ ...current, status: "idle" })),
      COPY_MESSAGE_MS,
    );
    return () => clearTimeout(timer);
  }, [state]);

  async function copy(text: string) {
    let status: CopyStatus;
    try {
      // Sem `navigator.clipboard` (página fora de HTTPS) cai no aviso de falha.
      await navigator.clipboard.writeText(text);
      status = "copied";
    } catch {
      status = "failed";
    }
    setState((current) => ({ status, attempt: current.attempt + 1 }));
  }

  return {
    /** Copiado ou falhou até o aviso sumir: o botão troca o texto ("Link copiado"). */
    status: state.status,
    announcement: copyAnnouncement(messages[state.status], state.attempt),
    copy,
  };
}
