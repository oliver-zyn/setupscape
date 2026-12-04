"use client";

import { useCopyFeedback } from "@/components/ui/useCopyFeedback";
import type { CopyStatus } from "@/lib/copy-feedback";
import styles from "./share.module.css";

const STATUS_MESSAGES: Readonly<Record<CopyStatus, string>> = {
  idle: "",
  copied: "Link copiado.",
  failed: "Não deu para copiar. Copie o endereço da barra do navegador.",
};

/** Copia o endereço completo do caminho (`/s/<slug>`) no site aberto agora. */
export function CopyLinkButton({ path }: { path: string }) {
  const { announcement, copy } = useCopyFeedback(STATUS_MESSAGES);

  return (
    <div className={styles.copy}>
      <button
        type="button"
        className={styles.secondaryButton}
        onClick={() => copy(new URL(path, window.location.origin).href)}
      >
        Copiar link
      </button>
      <p className={styles.copyStatus} role="status">
        {announcement}
      </p>
    </div>
  );
}
