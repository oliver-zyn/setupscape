"use client";

import { Button, ButtonLink } from "@/components/ui/Button";
import { useCopyFeedback } from "@/components/ui/useCopyFeedback";
import type { CopyStatus } from "@/lib/copy-feedback";
import { CARD_ERROR_MESSAGE, cardStatusMessage } from "@/lib/share-card/card-messages";
import { copySetupPath } from "@/lib/setups/share-path";
import { ShareCardMenu } from "./ShareCardMenu";
import { useShareCardDownload, type ShareCardContent } from "./useShareCardDownload";
import styles from "./ShareActions.module.css";

const LINK_MESSAGES: Readonly<Record<CopyStatus, string>> = {
  idle: "",
  copied: "Link copiado.",
  failed: "Não deu para copiar. Copie o endereço da barra do navegador.",
};

interface ShareActionsProps {
  slug: string;
  /** Endereço completo do link público, na origem pública (APP_URL). */
  href: string;
  /** Título, link curto e peças principais do card de imagem. */
  card: ShareCardContent;
}

/**
 * As ações da página do setup, compactas ao lado do título: "Montar o meu"
 * (abre uma cópia no editor; o original não muda), "Copiar link" (vira
 * "Link copiado") e o menu "Baixar card" ("Gerando…" no botão enquanto o
 * card sai). O andamento vai só para o leitor de tela; um erro aparece logo
 * abaixo dos botões, por cima do palco, sem mudar a altura da faixa.
 */
export function ShareActions({ slug, href, card }: ShareActionsProps) {
  const link = useCopyFeedback(LINK_MESSAGES);
  const download = useShareCardDownload(slug, card);
  const busy = download.status.kind === "generating" ? download.status.format : null;
  const notes = [
    link.status === "copied" ? link.announcement : "",
    cardStatusMessage(download.status, slug),
  ].filter(Boolean);
  const errors = [
    link.status === "failed" ? link.announcement : "",
    download.status.kind === "error" ? CARD_ERROR_MESSAGE : "",
  ].filter(Boolean);

  return (
    <div className={styles.actions}>
      <ButtonLink href={copySetupPath(slug)} variant="primary" size="compact">
        Montar o meu
      </ButtonLink>
      <Button variant="secondary" size="compact" onClick={() => link.copy(href)}>
        {link.status === "copied" ? "Link copiado" : "Copiar link"}
      </Button>
      <ShareCardMenu
        ready={download.ready}
        hint={download.hint}
        busy={busy}
        onChoose={(format) => void download.download(format)}
      />
      <p className={styles.visuallyHidden} role="status">
        {notes.join(" ")}
      </p>
      <p className={styles.error} role="alert">
        {errors.join(" ")}
      </p>
    </div>
  );
}
