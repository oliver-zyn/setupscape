import { SETUP_IMAGE_SIZE } from "@/lib/setups/setup-image";
import { CARD_COLORS, CARD_FALLBACK_FAMILY, CARD_WORDMARK, cardFont, type CardTypeRole } from "./card-style";
import type { CardFormat, CardFormatId } from "./formats";
import { fitText, wrapText, type MeasureText } from "./text";

/** O convite antes do link: a cena em 3D e, lá, a lista das peças. */
export const CARD_LINK_PREFIX = "Veja em 3D e as peças em ";

export interface CardBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Onde a cena entra, em pixels inteiros: é o tamanho em que ela é capturada. */
export interface CardScene extends CardBox {
  /**
   * Faixas, em pixels, em que a cena se funde no fundo (gradiente da cor do
   * fundo, na borda, até o transparente). O enquadramento deve deixar as
   * peças fora delas.
   */
  fade: { top: number; right: number; bottom: number; left: number };
}

/** Uma linha de texto; `y` é o meio da linha (`textBaseline = "middle"`). */
export interface CardText {
  text: string;
  x: number;
  y: number;
  role: CardTypeRole;
  size: number;
  /** O `font` do canvas (`cardFont`). */
  font: string;
  /** Altura da linha, para quem posiciona caixas (a imagem do link). */
  lineHeight: number;
  color: string;
  /** Inclinação em graus (`skewX`), em volta do meio da linha (a marca). */
  skew: number;
}

/** O filete de LED sob a marca, com brilho de `glow` pixels. */
export interface CardLed extends CardBox {
  color: string;
  glow: number;
}

export interface ShareCardLayout {
  width: number;
  height: number;
  scene: CardScene;
  led: CardLed;
  texts: CardText[];
}

export interface ShareCardContent {
  /** Título dado ao setup; null ou ausente: sem linha de título. */
  title?: string | null;
  /** Endereço curto do setup, sem protocolo (veja `shortSetupLink`); null: sem rodapé. */
  link: string | null;
  /** O que vem antes do link no rodapé. */
  linkPrefix?: string;
  /**
   * Só na imagem do link sem a imagem da cena: um título grande no lugar
   * dela (e o título não se repete na coluna).
   */
  heading?: string | null;
  /** Só na imagem genérica do site: a frase da coluna, embaixo da marca. */
  description?: string | null;
}

interface CommonMetrics {
  /** Margem lateral do texto. */
  margin: number;
  top: number;
  bottom: number;
  wordmarkSize: number;
  ledHeight: number;
  /** Da marca (com o filete) ao que vem depois. */
  headerGap: number;
  titleSize: number;
  titleMaxLines: number;
  /** Do título ao rodapé. */
  footerGap: number;
  linkSize: number;
  sceneFade: number;
}

/** Story e feed: a marca no alto, a cena de lado a lado com a altura que sobra e, embaixo, título e link. */
interface StackedMetrics extends CommonMetrics {
  kind: "stacked";
  /** Da cena ao título (ou ao rodapé). */
  contentGap: number;
}

/** Imagem do link: a cena na esquerda inteira e uma coluna de texto à direita. */
interface SideMetrics extends CommonMetrics {
  kind: "side";
  sceneWidth: number;
  /** Da cena à coluna. */
  gutter: number;
  headingSize: number;
  headingMaxLines: number;
  /** Margem do título grande dentro do lugar da cena. */
  headingInset: number;
  descriptionSize: number;
  descriptionMaxLines: number;
}

const METRICS: Readonly<Record<CardFormatId, StackedMetrics | SideMetrics>> = {
  story: {
    kind: "stacked",
    margin: 72,
    top: 72,
    bottom: 72,
    wordmarkSize: 56,
    ledHeight: 6,
    headerGap: 40,
    sceneFade: 96,
    contentGap: 36,
    titleSize: 56,
    titleMaxLines: 2,
    footerGap: 36,
    linkSize: 30,
  },
  feed: {
    kind: "stacked",
    margin: 60,
    top: 56,
    bottom: 52,
    wordmarkSize: 44,
    ledHeight: 5,
    headerGap: 28,
    sceneFade: 72,
    contentGap: 28,
    titleSize: 44,
    titleMaxLines: 2,
    footerGap: 26,
    linkSize: 26,
  },
  og: {
    kind: "side",
    sceneWidth: SETUP_IMAGE_SIZE.width,
    gutter: 44,
    margin: 48,
    top: 46,
    bottom: 42,
    wordmarkSize: 34,
    ledHeight: 4,
    headerGap: 30,
    sceneFade: 120,
    titleSize: 40,
    titleMaxLines: 4,
    footerGap: 24,
    linkSize: 17,
    headingSize: 54,
    headingMaxLines: 3,
    headingInset: 56,
    descriptionSize: 22,
    descriptionMaxLines: 4,
  },
};

/** Entrelinha da marca e dos títulos (`--leading-tight`). */
const TIGHT_LEADING = 1.1;
/** Entrelinha do rodapé e da descrição. */
const TEXT_LEADING = 1.3;
/** O filete fica logo abaixo da caixa da marca e brilha 0,42 do tamanho dela (8 px em 19 px no site). */
const LED_GLOW_RATIO = 0.42;

interface Frame<M extends CommonMetrics = CommonMetrics> {
  m: M;
  family: string;
  measure: MeasureText;
}

/**
 * Posições de tudo no card, no visual do site: fundo escuro, a marca com o
 * filete de LED, a cena grande, o título (se houver) e o link. Sem a lista
 * das peças: quem quiser saber o que procurar abre o link. No story e no
 * feed a cena fica com toda a altura que sobra; na imagem do link, com a
 * largura fixa da imagem guardada (`SETUP_IMAGE_SIZE`), e o título vai
 * maior na coluna. Títulos longos quebram; o rodapé vai para duas linhas
 * quando o convite e o link não cabem numa. Só o que nem assim cabe termina
 * em "…". `family` é a família da Archivo na página (no canvas) ou qualquer
 * uma (a imagem do link desenha com as instâncias estáticas).
 */
export function layoutShareCard(
  format: CardFormat,
  content: ShareCardContent,
  measure: MeasureText,
  family: string = CARD_FALLBACK_FAMILY,
): ShareCardLayout {
  const m = METRICS[format.id];
  return m.kind === "stacked"
    ? layoutStacked(format, content, { m, family, measure })
    : layoutSide(format, content, { m, family, measure });
}

/**
 * As faixas em que a cena se funde no fundo em cada formato (as de
 * `layoutShareCard`): a imagem da cena guardada ao salvar é capturada antes
 * do card e precisa delas para deixar as peças fora.
 */
export function sceneFade(format: CardFormatId): CardScene["fade"] {
  const m = METRICS[format];
  return m.kind === "stacked"
    ? { top: m.sceneFade, right: 0, bottom: m.sceneFade, left: 0 }
    : { top: 0, right: m.sceneFade, bottom: 0, left: 0 };
}

function layoutStacked(
  format: CardFormat,
  content: ShareCardContent,
  frame: Frame<StackedMetrics>,
): ShareCardLayout {
  const { m } = frame;
  const { width, height } = format;
  const innerWidth = width - 2 * m.margin;
  const header = wordmark(m.margin, m.top, frame);
  const footer = footerTexts(content, m.margin, innerWidth, height - m.bottom, frame);
  const title = titleAbove(content.title ?? null, m.margin, innerWidth, footer.top, frame);

  const sceneTop = Math.round(header.bottom + m.headerGap);
  const sceneBottom = Math.round(title.top - m.contentGap);
  return {
    width,
    height,
    scene: {
      x: 0,
      y: sceneTop,
      width,
      height: Math.max(1, sceneBottom - sceneTop),
      fade: sceneFade(format.id),
    },
    led: header.led,
    texts: [header.text, ...title.texts, ...footer.texts],
  };
}

function layoutSide(
  format: CardFormat,
  content: ShareCardContent,
  frame: Frame<SideMetrics>,
): ShareCardLayout {
  const { m } = frame;
  const { width, height } = format;
  const columnX = m.sceneWidth + m.gutter;
  const columnWidth = width - columnX - m.margin;
  const header = wordmark(columnX, m.top, frame);
  const footer = footerTexts(content, columnX, columnWidth, height - m.bottom, frame);
  const heading = content.heading ?? null;
  // Com o título grande no lugar da cena, ele não se repete na coluna.
  const title = titleAbove(heading === null ? (content.title ?? null) : null, columnX, columnWidth, footer.top, frame);
  const description = descriptionTexts(content.description ?? null, columnX, header.bottom + m.headerGap, columnWidth, frame);

  return {
    width,
    height,
    scene: {
      x: 0,
      y: 0,
      width: m.sceneWidth,
      height,
      fade: sceneFade(format.id),
    },
    led: header.led,
    texts: [
      header.text,
      ...description,
      ...title.texts,
      ...footer.texts,
      ...(heading === null ? [] : headingTexts(heading, height, frame)),
    ],
  };
}

function line(
  role: CardTypeRole,
  size: number,
  text: string,
  x: number,
  y: number,
  options: { color: string; lineHeight: number; family: string; skew?: number },
): CardText {
  return {
    text,
    x,
    y,
    role,
    size,
    font: cardFont(role, size, options.family),
    lineHeight: options.lineHeight,
    color: options.color,
    skew: options.skew ?? 0,
  };
}

/** "setupscape" no alto, inclinado, e o filete de LED logo abaixo da caixa dele. */
function wordmark(
  x: number,
  top: number,
  { m, family, measure }: Frame,
): { text: CardText; led: CardLed; bottom: number } {
  const size = m.wordmarkSize;
  const lineHeight = Math.round(size * TIGHT_LEADING);
  const middle = top + lineHeight / 2;
  const text = line("wordmark", size, CARD_WORDMARK.text, x, middle, {
    color: CARD_COLORS.text,
    lineHeight,
    family,
    skew: CARD_WORDMARK.skewDeg,
  });
  const ledTop = top + lineHeight;
  // O filete inclina junto com a marca (`skewX` em volta do meio da linha): fica um pouco à esquerda.
  const shift = Math.tan((CARD_WORDMARK.skewDeg * Math.PI) / 180) * (ledTop + m.ledHeight / 2 - middle);
  const led: CardLed = {
    x: x + shift,
    y: ledTop,
    width: measure(CARD_WORDMARK.text, text.font) * CARD_WORDMARK.ledWidth,
    height: m.ledHeight,
    color: CARD_COLORS.led,
    glow: size * LED_GLOW_RATIO,
  };
  return { text, led, bottom: ledTop + m.ledHeight };
}

/**
 * As linhas do título logo acima do rodapé (que começa em `footerTop`), e
 * onde elas começam; sem título, o começo é o do rodapé.
 */
function titleAbove(
  title: string | null,
  x: number,
  maxWidth: number,
  footerTop: number,
  { m, family, measure }: Frame,
): { top: number; texts: CardText[] } {
  if (title === null || title.trim() === "") return { top: footerTop, texts: [] };
  const lineHeight = Math.round(m.titleSize * TIGHT_LEADING);
  const font = cardFont("title", m.titleSize, family);
  const lines = wrapText(title, maxWidth, m.titleMaxLines, font, measure);
  const top = footerTop - m.footerGap - lines.length * lineHeight;
  return {
    top,
    texts: lines.map((text, index) =>
      line("title", m.titleSize, text, x, top + (index + 0.5) * lineHeight, {
        color: CARD_COLORS.text,
        lineHeight,
        family,
      }),
    ),
  };
}

/** O título grande no lugar da cena (imagem do link sem a imagem guardada), rente ao pé. */
function headingTexts(heading: string, height: number, frame: Frame<SideMetrics>): CardText[] {
  const { m, family, measure } = frame;
  const lineHeight = Math.round(m.headingSize * TIGHT_LEADING);
  const font = cardFont("title", m.headingSize, family);
  const lines = wrapText(heading, m.sceneWidth - 2 * m.headingInset, m.headingMaxLines, font, measure);
  const top = height - m.headingInset - lines.length * lineHeight;
  return lines.map((text, index) =>
    line("title", m.headingSize, text, m.headingInset, top + (index + 0.5) * lineHeight, {
      color: CARD_COLORS.text,
      lineHeight,
      family,
    }),
  );
}

/** A frase da imagem genérica, embaixo da marca. */
function descriptionTexts(
  description: string | null,
  x: number,
  top: number,
  maxWidth: number,
  { m, family, measure }: Frame<SideMetrics>,
): CardText[] {
  if (description === null) return [];
  const size = m.descriptionSize;
  const lineHeight = Math.round(size * TEXT_LEADING);
  const lines = wrapText(description, maxWidth, m.descriptionMaxLines, cardFont("body", size, family), measure);
  return lines.map((text, index) =>
    line("body", size, text, x, top + (index + 0.5) * lineHeight, {
      color: CARD_COLORS.muted,
      lineHeight,
      family,
    }),
  );
}

/**
 * O convite e o link logo depois, rente a `bottom`. Se os dois não cabem
 * numa linha, o link desce para a de baixo; o que nem sozinho na linha
 * cabe termina em "…".
 */
function footerTexts(
  content: ShareCardContent,
  x: number,
  maxWidth: number,
  bottom: number,
  { m, family, measure }: Frame,
): { top: number; texts: CardText[] } {
  if (content.link === null) return { top: bottom, texts: [] };
  const lineHeight = Math.round(m.linkSize * TEXT_LEADING);
  const font = cardFont("body", m.linkSize, family);
  const prefix = content.linkPrefix ?? CARD_LINK_PREFIX;
  const prefixWidth = measure(prefix, font);
  const options = { lineHeight, family };
  const oneLine = prefixWidth + measure(content.link, font) <= maxWidth;
  const linkY = bottom - lineHeight / 2;
  const prefixY = oneLine ? linkY : linkY - lineHeight;
  const linkX = oneLine ? x + prefixWidth : x;
  return {
    top: bottom - (oneLine ? 1 : 2) * lineHeight,
    texts: [
      line("body", m.linkSize, oneLine ? prefix : fitText(prefix, maxWidth, font, measure), x, prefixY, {
        ...options,
        color: CARD_COLORS.muted,
      }),
      line("body", m.linkSize, fitText(content.link, x + maxWidth - linkX, font, measure), linkX, linkY, {
        ...options,
        color: CARD_COLORS.text,
      }),
    ],
  };
}
