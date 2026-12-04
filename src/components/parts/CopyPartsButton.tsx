"use client";

import { useEffect, useState } from "react";
import styles from "./PartsList.module.css";

type CopyStatus = "idle" | "copied" | "failed";

const STATUS_MESSAGES: Readonly<Record<CopyStatus, string>> = {
  idle: "",
  copied: "Lista copiada.",
  failed: "Não deu para copiar. Selecione a lista e copie à mão.",
};

/** Tempo até a mensagem sumir, para o próximo clique ser anunciado de novo. */
const MESSAGE_MS = 4000;

export function CopyPartsButton({ text }: { text: string }) {
  const [status, setStatus] = useState<CopyStatus>("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      // Sem `navigator.clipboard` (página fora de HTTPS) cai no aviso de falha.
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <div className={styles.copy}>
      <button type="button" className={styles.copyButton} onClick={copy}>
        Copiar lista
      </button>
      <p className={styles.copyStatus} role="status" aria-live="polite">
        {STATUS_MESSAGES[status]}
      </p>
    </div>
  );
}
