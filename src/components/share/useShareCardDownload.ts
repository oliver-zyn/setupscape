"use client";

import { useRef, useState } from "react";
import { cardHint, type CardStatus } from "@/lib/share-card/card-messages";
import type { CardPart } from "@/lib/share-card/card-parts";
import {
  SHARE_CARD_FORMATS,
  shareCardFileName,
  type ShareCardFormatId,
} from "@/lib/share-card/formats";
import { renderShareCard } from "./renderShareCard";
import { useShareCard } from "./ShareCardProvider";

/** O PNG baixado fica disponível por este tempo antes de o endereço ser liberado. */
const DOWNLOAD_URL_TTL_MS = 10_000;

/** O que entra no card de imagem, além da cena. */
export interface ShareCardContent {
  /** Título dado ao setup, ou null. */
  title: string | null;
  /** Link curto do rodapé, na origem pública (veja `shortSetupLink`). */
  link: string;
  /** Até 5 peças principais, de `cardParts`. */
  parts: readonly CardPart[];
}

/**
 * Gera e baixa o card (story ou feed): PNG feito no navegador com a cena na
 * vista e na luz escolhidas, o título (se houver), as peças principais e o
 * link curto. Sem a captura da cena (carregando ou com falha), não há card e
 * `hint` diz por quê. Um card por vez.
 */
export function useShareCardDownload(slug: string, content: ShareCardContent) {
  const { snapshot, sceneFailed } = useShareCard();
  const [status, setStatus] = useState<CardStatus>({ kind: "idle" });
  const running = useRef(false);

  async function download(format: ShareCardFormatId) {
    if (running.current || snapshot === null) return;
    running.current = true;
    setStatus({ kind: "generating", format });
    try {
      await nextPaint();
      const blob = await renderShareCard({
        format: SHARE_CARD_FORMATS[format],
        title: content.title,
        parts: content.parts,
        link: content.link,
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

  return {
    status,
    ready: snapshot !== null,
    hint: cardHint({ snapshotReady: snapshot !== null, sceneFailed }),
    download,
  };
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
