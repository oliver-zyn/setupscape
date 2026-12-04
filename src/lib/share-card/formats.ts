export type ShareCardFormatId = "story" | "feed";

export interface ShareCardFormat {
  id: ShareCardFormatId;
  /** Tamanho final do PNG, em pixels. */
  width: number;
  height: number;
}

/** Story vertical (9:16) e feed (4:5), os tamanhos que as redes recomendam. */
export const SHARE_CARD_FORMATS: Readonly<Record<ShareCardFormatId, ShareCardFormat>> = {
  story: { id: "story", width: 1080, height: 1920 },
  feed: { id: "feed", width: 1080, height: 1350 },
};

/** Ordem dos botões de download. */
export const SHARE_CARD_FORMAT_IDS: readonly ShareCardFormatId[] = ["story", "feed"];

/** Nome do PNG baixado: `setupscape-<slug>-story.png`. */
export function shareCardFileName(slug: string, format: ShareCardFormatId): string {
  return `setupscape-${slug}-${format}.png`;
}
