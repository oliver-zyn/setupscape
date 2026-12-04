"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  CARD_ERROR_MESSAGE,
  cardHint,
  cardStatusMessage,
  type CardStatus,
} from "@/lib/share-card/card-messages";
import type { CardPart } from "@/lib/share-card/card-parts";
import {
  SHARE_CARD_FORMAT_IDS,
  SHARE_CARD_FORMATS,
  shareCardFileName,
  type ShareCardFormatId,
} from "@/lib/share-card/formats";
import { renderShareCard } from "./renderShareCard";
import { useShareCard } from "./ShareCardProvider";
import styles from "./share.module.css";

/** O PNG baixado fica disponível por este tempo antes de o endereço ser liberado. */
const DOWNLOAD_URL_TTL_MS = 10_000;

interface ShareCardButtonsProps {
  slug: string;
  /** Título dado ao setup, ou null. */
  title: string | null;
  /** Link curto do rodapé, na origem pública (veja `shortSetupLink`). */
  link: string;
  /** Até 5 peças principais, de `cardParts`. */
  parts: readonly CardPart[];
}

/**
 * "Baixar card (story)" e "Baixar card (feed)": PNG gerado no navegador com a
 * cena na vista e na luz escolhidas, o título (se houver), as peças
 * principais e o link curto. Sem a cena 3D
 * (carregando ou com falha), os botões ficam desativados e o texto diz por quê.
 */
export function ShareCardButtons({ slug, title, link, parts }: ShareCardButtonsProps) {
  const { snapshot, sceneFailed } = useShareCard();
  const [status, setStatus] = useState<CardStatus>({ kind: "idle" });
  const running = useRef(false);
  const titleId = useId();
  const hintId = useId();

  async function download(format: ShareCardFormatId) {
    if (running.current || snapshot === null) return;
    running.current = true;
    setStatus({ kind: "generating", format });
    try {
      await nextPaint();
      const blob = await renderShareCard({
        format: SHARE_CARD_FORMATS[format],
        title,
        parts,
        link,
        snapshot,
      });
      saveFile(blob, shareCardFileName(slug, format));
      setStatus({ kind: "done", format });
    } catch (error) {
      console.error("Card de imagem:", error);
      setStatus({ kind: "error" });
    } finally {
      running.current = false;
    }
  }

  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.cardTitle}>
        Card para redes sociais
      </h2>
      <div className={styles.actions}>
        {SHARE_CARD_FORMAT_IDS.map((format) => (
          <Button
            key={format}
            variant="secondary"
            disabled={snapshot === null}
            loading={status.kind === "generating" && status.format === format}
            loadingText="Gerando…"
            aria-disabled={status.kind === "generating" || undefined}
            aria-describedby={hintId}
            onClick={() => download(format)}
          >
            {`Baixar card (${format})`}
          </Button>
        ))}
      </div>
      <p id={hintId} className={styles.hint}>
        {cardHint({ snapshotReady: snapshot !== null, sceneFailed })}
      </p>
      <p className={styles.copyStatus} role="status">
        {cardStatusMessage(status, slug)}
      </p>
      <p className={styles.error} role="alert">
        {status.kind === "error" ? CARD_ERROR_MESSAGE : ""}
      </p>
    </section>
  );
}

/** Espera o "Gerando…" aparecer antes do trabalho pesado (a captura é síncrona). */
function nextPaint(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

function saveFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_TTL_MS);
}
