"use client";

import { useId, useRef, useState } from "react";
import type { CardPart } from "@/lib/share-card/card-parts";
import {
  SHARE_CARD_FORMAT_IDS,
  SHARE_CARD_FORMATS,
  shareCardFileName,
  type ShareCardFormatId,
} from "@/lib/share-card/formats";
import { shortSetupLink } from "@/lib/share-card/short-link";
import { renderShareCard } from "./renderShareCard";
import { useShareCard } from "./ShareCardProvider";
import styles from "./share.module.css";

type CardStatus =
  | { kind: "idle" }
  | { kind: "generating"; format: ShareCardFormatId }
  | { kind: "done"; format: ShareCardFormatId }
  | { kind: "error" };

/** O PNG baixado fica disponível por este tempo antes de o endereço ser liberado. */
const DOWNLOAD_URL_TTL_MS = 10_000;

interface ShareCardButtonsProps {
  slug: string;
  /** Até 5 peças principais, de `cardParts`. */
  parts: readonly CardPart[];
}

/**
 * "Baixar card (story)" e "Baixar card (feed)": PNG gerado no navegador com a
 * cena na vista escolhida, as peças principais e o link curto. Enquanto a
 * cena 3D não existe, os botões ficam desativados e o texto diz por quê.
 */
export function ShareCardButtons({ slug, parts }: ShareCardButtonsProps) {
  const { snapshot } = useShareCard();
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
        parts,
        link: shortSetupLink(window.location.origin, slug),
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
          <button
            key={format}
            type="button"
            className={styles.secondaryButton}
            disabled={snapshot === null}
            aria-disabled={status.kind === "generating" || undefined}
            aria-describedby={hintId}
            onClick={() => download(format)}
          >
            {status.kind === "generating" && status.format === format
              ? "Gerando…"
              : `Baixar card (${format})`}
          </button>
        ))}
      </div>
      <p id={hintId} className={styles.hint}>
        {snapshot === null
          ? "O card usa a cena 3D: espere ela carregar."
          : "PNG com a cena na vista escolhida, as peças principais e o link."}
      </p>
      <p className={styles.copyStatus} role="status">
        {statusMessage(status, slug)}
      </p>
      <p className={styles.error} role="alert">
        {status.kind === "error" ? "Não deu para gerar o card. Tente de novo." : ""}
      </p>
    </section>
  );
}

function statusMessage(status: CardStatus, slug: string): string {
  if (status.kind === "generating") return `Gerando o card (${status.format})…`;
  if (status.kind === "done") return `Card baixado: ${shareCardFileName(slug, status.format)}.`;
  return "";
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
