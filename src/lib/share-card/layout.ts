import { SETUP_IMAGE_SIZE } from "@/lib/setups/setup-image";
import { MAX_CARD_PARTS, type CardPart } from "./card-parts";
import {
  CARD_COLORS,
  CARD_FALLBACK_FAMILY,
  CARD_LABEL_TRACKING_EM,
  CARD_WORDMARK,
  CARD_ZONE_COLORS,
  cardFont,
  type CardTypeRole,
} from "./card-style";
import type { CardFormat, CardFormatId } from "./formats";
import { fitText, fitsInLines, wrapText, type MeasureText } from "./text";

export const CARD_LINK_PREFIX = "Veja em 3D em ";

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
  /** Espaço depois de cada letra, em pixels (rótulos em caixa alta). */
  tracking: number;
  /** Inclinação em graus (`skewX`), em volta do meio da linha (a marca). */
  skew: number;
}

/** Ponto da luz por zona, ao lado do rótulo da peça. */
export interface CardDot {
  x: number;
  y: number;
  radius: number;
  color: string;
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
  dots: CardDot[];
  texts: CardText[];
}

export interface ShareCardContent {
  /** Título dado ao setup; null ou ausente: sem linha de título. */
  title?: string | null;
  parts: readonly CardPart[];
  /** Endereço curto do setup, sem protocolo (veja `shortSetupLink`); null: sem rodapé. */
  link: string | null;
  /** O que vem antes do link no rodapé. */
  linkPrefix?: string;
  /**
   * Só na imagem do link sem a imagem da cena: um título grande no lugar
   * dela (e o título não se repete na coluna).
   */
  heading?: string | null;
  /** Texto no lugar da lista quando não há peças (imagem do link). */
  description?: string | null;
}

/** Medidas da lista de peças: rótulo em caixa alta em cima, nome embaixo. */
interface ListMetrics {
  labelSize: number;
  labelLineHeight: number;
  /** Entre o rótulo e o nome. */
  labelGap: number;
  /**
   * Tamanho dos nomes numa linha. Se algum não cabe, a lista toda diminui até
   * `minNameSize`; se nem assim cabe, os nomes quebram em até `nameMaxLines`
   * linhas no `minNameSize`.
   */
  nameSize: number;
  minNameSize: number;
  /** Altura da linha do nome em relação ao tamanho. */
  nameLeading: number;
  nameMaxLines: number;
  rowGap: number;
  /** Uma coluna, ou duas lado a lado (a primeira com a metade de cima). */
  columns: 1 | 2;
  columnGap: number;
}

interface CommonMetrics extends ListMetrics {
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
  titleGap: number;
  /** Espaço mínimo entre a lista e o rodapé. */
  listGap: number;
  linkSize: number;
  sceneFade: number;
}

/** Story e feed: a marca no alto, a cena de lado a lado e, embaixo, título, peças e link. */
interface StackedMetrics extends CommonMetrics {
  kind: "stacked";
  /** Da cena ao título (ou à lista). */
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
    titleGap: 36,
    labelSize: 22,
    labelLineHeight: 28,
    labelGap: 6,
    nameSize: 42,
    minNameSize: 32,
    nameLeading: 1.15,
    nameMaxLines: 2,
    rowGap: 26,
    columns: 1,
    columnGap: 0,
    listGap: 44,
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
    titleMaxLines: 1,
    titleGap: 26,
    labelSize: 19,
    labelLineHeight: 24,
    labelGap: 4,
    nameSize: 34,
    minNameSize: 27,
    nameLeading: 1.15,
    nameMaxLines: 2,
    rowGap: 20,
    columns: 2,
    columnGap: 48,
    listGap: 32,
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
    titleSize: 26,
    titleMaxLines: 2,
    titleGap: 22,
    labelSize: 14,
    labelLineHeight: 18,
    labelGap: 3,
    nameSize: 24,
    minNameSize: 20,
    nameLeading: 1.18,
    nameMaxLines: 2,
    rowGap: 14,
    columns: 1,
    columnGap: 0,
    listGap: 20,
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
/** Ponto da zona: diâmetro e espaço até o rótulo, em relação ao tamanho do rótulo. */
const DOT_DIAMETER = 0.5;
const DOT_GAP = 0.6;

interface Frame<M extends CommonMetrics = CommonMetrics> {
  m: M;
  family: string;
  measure: MeasureText;
}

/**
 * Posições de tudo no card, no visual do site: fundo escuro, a marca com o
 * filete de LED, a cena grande e a lista das peças (rótulo pequeno em caixa
 * alta com o ponto da zona, e o nome curto embaixo) e o link. No story e no
 * feed a cena fica com a altura que sobra; na imagem do link, com a largura
 * fixa da imagem guardada (`SETUP_IMAGE_SIZE`). Nome longo diminui a fonte
 * da lista (até `minNameSize`) e, se nem assim cabe numa linha, quebra em
 * duas; títulos longos quebram. Só o que nem assim cabe termina em "…".
 * `family` é a família da Archivo na página (no canvas) ou qualquer uma
 * (a imagem do link desenha com as instâncias estáticas).
 */
export function layoutShareCard(
  format: CardFormat,
  content: ShareCardContent,
  measure: MeasureText,
  family: string = CARD_FALLBACK_FAMILY,
): ShareCardLayout {
  const m = METRICS[format.id];
  const limited = { ...content, parts: content.parts.slice(0, MAX_CARD_PARTS) };
  return m.kind === "stacked"
    ? layoutStacked(format, limited, { m, family, measure })
    : layoutSide(format, limited, { m, family, measure });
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
  const texts: CardText[] = [header.text];
  const dots: CardDot[] = [];

  const footer = footerTexts(content, m.margin, innerWidth, height - m.bottom, frame);
  texts.push(...footer.texts);

  const list = layoutList(content.parts, innerWidth, frame);
  const listTop = footer.top - (list.height > 0 ? m.listGap + list.height : 0);
  texts.push(...list.texts.map((text) => ({ ...text, x: text.x + m.margin, y: text.y + listTop })));
  dots.push(...list.dots.map((dot) => ({ ...dot, x: dot.x + m.margin, y: dot.y + listTop })));

  const titleBlock = titleTexts(content.title ?? null, m.titleMaxLines, innerWidth, frame);
  const titleTop = listTop - (titleBlock.height > 0 ? titleBlock.height + m.titleGap : 0);
  texts.push(...titleBlock.texts.map((text) => ({ ...text, x: m.margin, y: text.y + titleTop })));

  const sceneTop = Math.round(header.bottom + m.headerGap);
  const sceneBottom = Math.round(titleTop - m.contentGap);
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
    dots,
    texts,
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
  const top = header.bottom + m.headerGap;
  const room = footer.top - m.listGap - top;

  // Sem espaço para tudo: o título fica numa linha e, se ainda faltar, saem peças do fim.
  let parts = content.parts;
  let titleLines = m.titleMaxLines;
  const title = heading === null ? (content.title ?? null) : null;
  let column = sideColumn(title, titleLines, parts, content.description ?? null, columnWidth, frame);
  while (column.height > room && (titleLines > 1 || parts.length > 1)) {
    if (title !== null && titleLines > 1) titleLines -= 1;
    else parts = parts.slice(0, -1);
    column = sideColumn(title, titleLines, parts, content.description ?? null, columnWidth, frame);
  }

  const texts: CardText[] = [header.text, ...footer.texts];
  texts.push(...column.texts.map((text) => ({ ...text, x: text.x + columnX, y: text.y + top })));
  const dots = column.dots.map((dot) => ({ ...dot, x: dot.x + columnX, y: dot.y + top }));
  if (heading !== null) texts.push(...headingTexts(heading, height, frame));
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
    dots,
    texts,
  };
}

interface Block {
  height: number;
  texts: CardText[];
  dots: CardDot[];
}

/** Título, peças (ou a descrição) da coluna da imagem do link, a partir do topo dela. */
function sideColumn(
  title: string | null,
  titleLines: number,
  parts: readonly CardPart[],
  description: string | null,
  columnWidth: number,
  frame: Frame<SideMetrics>,
): Block {
  const { m } = frame;
  const titleBlock = titleTexts(title, titleLines, columnWidth, frame);
  const offset = titleBlock.height > 0 ? titleBlock.height + m.titleGap : 0;
  const body =
    parts.length > 0
      ? layoutList(parts, columnWidth, frame)
      : descriptionBlock(description, columnWidth, frame);
  return {
    height: offset + body.height,
    texts: [
      ...titleBlock.texts,
      ...body.texts.map((text) => ({ ...text, y: text.y + offset })),
    ],
    dots: body.dots.map((dot) => ({ ...dot, y: dot.y + offset })),
  };
}

function line(
  role: CardTypeRole,
  size: number,
  text: string,
  x: number,
  y: number,
  options: { color: string; lineHeight: number; family: string; tracking?: number; skew?: number },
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
    tracking: options.tracking ?? 0,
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

/** As linhas do título a partir de 0, e a altura que ocupam (0 sem título). */
function titleTexts(
  title: string | null,
  maxLines: number,
  maxWidth: number,
  { m, family, measure }: Frame,
): Block {
  if (title === null || title.trim() === "") return { height: 0, texts: [], dots: [] };
  const lineHeight = Math.round(m.titleSize * TIGHT_LEADING);
  const font = cardFont("title", m.titleSize, family);
  const lines = wrapText(title, maxWidth, maxLines, font, measure);
  const texts = lines.map((text, index) =>
    line("title", m.titleSize, text, 0, (index + 0.5) * lineHeight, {
      color: CARD_COLORS.text,
      lineHeight,
      family,
    }),
  );
  return { height: lines.length * lineHeight, texts, dots: [] };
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

function descriptionBlock(
  description: string | null,
  maxWidth: number,
  { m, family, measure }: Frame<SideMetrics>,
): Block {
  if (description === null) return { height: 0, texts: [], dots: [] };
  const size = m.descriptionSize;
  const lineHeight = Math.round(size * TEXT_LEADING);
  const lines = wrapText(description, maxWidth, m.descriptionMaxLines, cardFont("body", size, family), measure);
  return {
    height: lines.length * lineHeight,
    texts: lines.map((text, index) =>
      line("body", size, text, 0, (index + 0.5) * lineHeight, {
        color: CARD_COLORS.muted,
        lineHeight,
        family,
      }),
    ),
    dots: [],
  };
}

/** "Veja em 3D em" e o link logo depois, rente a `bottom`; link longo termina em "…". */
function footerTexts(
  content: ShareCardContent,
  x: number,
  maxWidth: number,
  bottom: number,
  { m, family, measure }: Frame,
): { top: number; texts: CardText[] } {
  if (content.link === null) return { top: bottom, texts: [] };
  const lineHeight = Math.round(m.linkSize * TEXT_LEADING);
  const y = bottom - lineHeight / 2;
  const font = cardFont("body", m.linkSize, family);
  const prefix = content.linkPrefix ?? CARD_LINK_PREFIX;
  const prefixWidth = measure(prefix, font);
  const options = { lineHeight, family };
  return {
    top: bottom - lineHeight,
    texts: [
      line("body", m.linkSize, prefix, x, y, { ...options, color: CARD_COLORS.muted }),
      line("body", m.linkSize, fitText(content.link, maxWidth - prefixWidth, font, measure), x + prefixWidth, y, {
        ...options,
        color: CARD_COLORS.text,
      }),
    ],
  };
}

/** As peças em uma ou duas colunas, com posições a partir do canto da lista. */
function layoutList(parts: readonly CardPart[], width: number, frame: Frame): Block {
  const { m } = frame;
  if (parts.length === 0) return { height: 0, texts: [], dots: [] };
  const columns = m.columns === 2 && parts.length > 1 ? 2 : 1;
  const columnWidth = columns === 2 ? (width - m.columnGap) / 2 : width;
  const { size, lines } = fittingNames(parts, columnWidth, frame);
  const split = Math.ceil(parts.length / columns);
  const blocks = [parts.slice(0, split), parts.slice(split)]
    .filter((column) => column.length > 0)
    .map((column, index) => {
      const block = listColumn(column, columnWidth, size, lines, frame);
      const x = index * (columnWidth + m.columnGap);
      return {
        height: block.height,
        texts: block.texts.map((text) => ({ ...text, x: text.x + x })),
        dots: block.dots.map((dot) => ({ ...dot, x: dot.x + x })),
      };
    });
  return {
    height: Math.max(...blocks.map((block) => block.height)),
    texts: blocks.flatMap((block) => block.texts),
    dots: blocks.flatMap((block) => block.dots),
  };
}

function listColumn(
  parts: readonly CardPart[],
  width: number,
  nameSize: number,
  maxLines: number,
  { m, family, measure }: Frame,
): Block {
  const labelFont = cardFont("label", m.labelSize, family);
  const tracking = m.labelSize * CARD_LABEL_TRACKING_EM;
  const trackedMeasure: MeasureText = (text, font) =>
    measure(text, font) + tracking * Array.from(text).length;
  const dotDiameter = m.labelSize * DOT_DIAMETER;
  const labelX = dotDiameter + m.labelSize * DOT_GAP;
  const nameFont = cardFont("name", nameSize, family);
  const nameLineHeight = Math.round(nameSize * m.nameLeading);
  const texts: CardText[] = [];
  const dots: CardDot[] = [];
  let y = 0;
  parts.forEach((part, index) => {
    if (index > 0) y += m.rowGap;
    const labelY = y + m.labelLineHeight / 2;
    dots.push({ x: dotDiameter / 2, y: labelY, radius: dotDiameter / 2, color: CARD_ZONE_COLORS[part.group] });
    const label = fitText(cardLabel(part.label), width - labelX, labelFont, trackedMeasure);
    texts.push(
      line("label", m.labelSize, label, labelX, labelY, {
        color: CARD_COLORS.muted,
        lineHeight: m.labelLineHeight,
        family,
        tracking,
      }),
    );
    y += m.labelLineHeight + m.labelGap;
    const lines = wrapText(part.name, width, maxLines, nameFont, measure);
    lines.forEach((text, lineIndex) => {
      texts.push(
        line("name", nameSize, text, 0, y + (lineIndex + 0.5) * nameLineHeight, {
          color: CARD_COLORS.text,
          lineHeight: nameLineHeight,
          family,
        }),
      );
    });
    y += Math.max(1, lines.length) * nameLineHeight;
  });
  return { height: y, texts, dots };
}

/** O rótulo da categoria em caixa alta, como "PEÇAS DO SETUP" no site. */
export function cardLabel(label: string): string {
  return label.toLocaleUpperCase("pt-BR");
}

/**
 * Fonte e linhas dos nomes, iguais na lista toda: o maior tamanho, de
 * `nameSize` até `minNameSize`, em que todos cabem inteiros numa linha; se
 * nem no menor cabem, o menor com até `nameMaxLines` linhas (o que nem assim
 * cabe termina em "…").
 */
function fittingNames(
  parts: readonly CardPart[],
  nameWidth: number,
  { m, family, measure }: Frame,
): { size: number; lines: number } {
  for (let size = m.nameSize; size >= m.minNameSize; size -= 1) {
    const font = cardFont("name", size, family);
    if (parts.every((part) => fitsInLines(part.name, nameWidth, 1, font, measure))) {
      return { size, lines: 1 };
    }
  }
  return { size: m.minNameSize, lines: m.nameMaxLines };
}
