export type ShareCardFormatId = "story" | "feed";

/** Os formatos com o mesmo visual: os dois do card baixado e a imagem do link (`og`). */
export type CardFormatId = ShareCardFormatId | "og";

export interface CardFormat<Id extends CardFormatId = CardFormatId> {
  id: Id;
  /** Tamanho final da imagem, em pixels. */
  width: number;
  height: number;
}

export type ShareCardFormat = CardFormat<ShareCardFormatId>;

/** Story vertical (9:16) e feed (4:5), os tamanhos que as redes recomendam. */
export const SHARE_CARD_FORMATS: Readonly<Record<ShareCardFormatId, ShareCardFormat>> = {
  story: { id: "story", width: 1080, height: 1920 },
  feed: { id: "feed", width: 1080, height: 1350 },
};

/** A imagem Open Graph do link `/s/[slug]` (1,91:1). */
export const OG_CARD_FORMAT: CardFormat<"og"> = { id: "og", width: 1200, height: 630 };

/** Ordem dos botões de download. */
export const SHARE_CARD_FORMAT_IDS: readonly ShareCardFormatId[] = ["story", "feed"];

/** Nome do PNG baixado: `setupscape-<slug>-story.png`. */
export function shareCardFileName(slug: string, format: ShareCardFormatId): string {
  return `setupscape-${slug}-${format}.png`;
}
