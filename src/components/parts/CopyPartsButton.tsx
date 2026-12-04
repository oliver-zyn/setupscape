"use client";

import { useCopyFeedback } from "@/components/ui/useCopyFeedback";
import type { CopyStatus } from "@/lib/copy-feedback";
import styles from "./PartsList.module.css";

const STATUS_MESSAGES: Readonly<Record<CopyStatus, string>> = {
  idle: "",
  copied: "Lista copiada.",
  failed: "Não deu para copiar. Selecione a lista e copie à mão.",
};

export function CopyPartsButton({ text }: { text: string }) {
  const { announcement, copy } = useCopyFeedback(STATUS_MESSAGES);

  return (
    <div className={styles.copy}>
      <button type="button" className={styles.copyButton} onClick={() => copy(text)}>
        Copiar lista
      </button>
      <p className={styles.copyStatus} role="status">
        {announcement}
      </p>
    </div>
  );
}
