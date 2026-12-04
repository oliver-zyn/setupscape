"use client";

import { Button } from "@/components/ui/Button";
import { useCopyFeedback } from "@/components/ui/useCopyFeedback";
import type { CopyStatus } from "@/lib/copy-feedback";
import styles from "./share.module.css";

const STATUS_MESSAGES: Readonly<Record<CopyStatus, string>> = {
  idle: "",
  copied: "Link copiado.",
  failed: "Não deu para copiar. Copie o endereço da barra do navegador.",
};

/**
 * Copia o endereço completo do setup, montado no servidor com a origem
 * pública (APP_URL): nunca o localhost de quem está desenvolvendo.
 */
export function CopyLinkButton({ href }: { href: string }) {
  const { announcement, copy } = useCopyFeedback(STATUS_MESSAGES);

  return (
    <div className={styles.copy}>
      <Button variant="secondary" onClick={() => copy(href)}>
        Copiar link
      </Button>
      <p className={styles.copyStatus} role="status">
        {announcement}
      </p>
    </div>
  );
}
