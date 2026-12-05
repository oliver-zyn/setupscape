"use client";

import { Button } from "@/components/ui/Button";
import { useCopyFeedback } from "@/components/ui/useCopyFeedback";
import type { CopyStatus } from "@/lib/copy-feedback";
import styles from "./PartsList.module.css";

const STATUS_MESSAGES: Readonly<Record<CopyStatus, string>> = {
  idle: "",
  copied: "Lista copiada.",
  failed: "Não deu para copiar. Selecione a lista e copie à mão.",
};

/**
 * "Copiar lista" (vira "Lista copiada"): a lista em texto simples, um grupo
 * por bloco. O sucesso já está no botão e vai só para o leitor de tela; a
 * falha aparece embaixo, com o que fazer.
 */
export function CopyPartsButton({ text }: { text: string }) {
  const { status, announcement, copy } = useCopyFeedback(STATUS_MESSAGES);

  return (
    <>
      <Button variant="ghost" size="compact" onClick={() => copy(text)}>
        {status === "copied" ? "Lista copiada" : "Copiar lista"}
      </Button>
      <p
        className={status === "failed" ? styles.copyError : styles.visuallyHidden}
        role="status"
      >
        {announcement}
      </p>
    </>
  );
}
