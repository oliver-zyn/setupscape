import { MAX_CARD_PARTS, type CardPart } from "./card-parts";
import type { ShareCardFormat, ShareCardFormatId } from "./formats";
import { fitText, fitsInLines, wrapText, type MeasureText } from "./text";

/** As cores do site (variáveis de `:root` em globals.css). */
export const CARD_COLORS = {
  background: "#f4f4f2",
  surface: "#ffffff",
  text: "#1d1d1f",
  muted: "#6b6b70",
  border: "#e2e2df",
  accent: "#2b2d42",
} as const;

/** A mesma pilha do site: só fontes do sistema, nada baixado. */
export const CARD_FONT_FAMILY =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export const CARD_BRAND = "Setupscape";
export const CARD_LINK_PREFIX = "Veja em 3D em ";

export interface CardRect {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

/** Uma linha de texto; `y` é o meio da linha (`textBaseline = "middle"`). */
export interface CardText {
  text: string;
  x: number;
  y: number;
  font: string;
  color: string;
}

export interface ShareCardLayout {
  width: number;
  height: number;
  /** Onde entra a cena, em pixels inteiros: é o tamanho em que ela é capturada. */
  scene: CardRect;
  /** Fundo branco da lista de peças; null quando não há peças. */
  panel: CardRect | null;
  texts: CardText[];
}

export interface ShareCardContent {
  /** Título dado ao setup, logo abaixo da marca; null ou ausente: sem linha de título. */
  title?: string | null;
  parts: readonly CardPart[];
  /** Endereço curto do setup, sem protocolo (veja `shortSetupLink`). */
  link: string;
}

interface Metrics {
  /** Distância até a borda da imagem. */
  margin: number;
  /** Espaço entre marca, cena, lista e rodapé. */
  gap: number;
  radius: number;
  brandSize: number;
  titleSize: number;
  titleLineHeight: number;
  /** O story tem altura para o título em duas linhas; o feed, uma. */
  titleMaxLines: number;
  panelPadding: number;
  labelSize: number;
  /**
   * Tamanho dos nomes numa linha. Se algum não cabe, a lista toda diminui até
   * `minNameSize`; se nem assim cabe, os nomes quebram em até `nameMaxLines`
   * linhas no `minNameSize`.
   */
  nameSize: number;
  minNameSize: number;
  /** Altura da linha no `nameSize`; diminui na mesma proporção da fonte. */
  nameLineHeight: number;
  nameMaxLines: number;
  rowGap: number;
  /** Entre a coluna de categorias e a de nomes. */
  columnGap: number;
  linkSize: number;
}

const METRICS: Readonly<Record<ShareCardFormatId, Metrics>> = {
  story: {
    margin: 64,
    gap: 40,
    radius: 32,
    brandSize: 64,
    titleSize: 56,
    titleLineHeight: 68,
    titleMaxLines: 2,
    panelPadding: 44,
    labelSize: 30,
    nameSize: 40,
    minNameSize: 28,
    nameLineHeight: 52,
    nameMaxLines: 2,
    rowGap: 24,
    columnGap: 32,
    linkSize: 34,
  },
  feed: {
    margin: 56,
    gap: 28,
    radius: 28,
    brandSize: 52,
    titleSize: 42,
    titleLineHeight: 52,
    titleMaxLines: 1,
    panelPadding: 32,
    labelSize: 26,
    nameSize: 34,
    minNameSize: 28,
    nameLineHeight: 44,
    nameMaxLines: 2,
    rowGap: 14,
    columnGap: 28,
    linkSize: 28,
  },
};

/** Altura de uma linha avulsa (marca, rodapé) em relação ao tamanho da fonte. */
const LINE_HEIGHT = 1.3;
/** A coluna de categorias nunca passa desta fração da largura do painel. */
const MAX_LABEL_COLUMN = 0.4;

export function cardFont(weight: number, size: number): string {
  return `${weight} ${size}px ${CARD_FONT_FAMILY}`;
}

/**
 * Posições de tudo no card: a marca e o título do setup (se houver) no alto,
 * a cena no meio, a lista das peças num painel branco e o link no rodapé. A
 * cena fica com a altura que sobra. Nome longo diminui a fonte da lista (até
 * `minNameSize`) e, se nem assim cabe numa linha, quebra em duas; títulos
 * longos quebram de linha (story). Só o que nem assim cabe termina em "…".
 */
export function layoutShareCard(
  format: ShareCardFormat,
  content: ShareCardContent,
  measure: MeasureText,
): ShareCardLayout {
  const m = METRICS[format.id];
  const { width, height } = format;
  const innerWidth = width - 2 * m.margin;
  const texts: CardText[] = [];

  const brandHeight = Math.round(m.brandSize * LINE_HEIGHT);
  texts.push({
    text: CARD_BRAND,
    x: m.margin,
    y: m.margin + brandHeight / 2,
    font: cardFont(700, m.brandSize),
    color: CARD_COLORS.accent,
  });

  const title = titleTexts(content.title ?? null, m, innerWidth, m.margin + brandHeight, measure);
  texts.push(...title.texts);

  const linkHeight = Math.round(m.linkSize * LINE_HEIGHT);
  const footerTop = height - m.margin - linkHeight;
  texts.push(...footerTexts(content.link, m, innerWidth, footerTop + linkHeight / 2, measure));

  const list = layoutParts(content.parts.slice(0, MAX_CARD_PARTS), m, innerWidth, measure);
  const panelBottom = footerTop - m.gap;
  const panel: CardRect | null =
    list === null
      ? null
      : {
          x: m.margin,
          y: panelBottom - list.height,
          width: innerWidth,
          height: list.height,
          radius: m.radius,
        };
  if (panel && list) {
    texts.push(...list.texts.map((text) => ({ ...text, x: text.x + panel.x, y: text.y + panel.y })));
  }

  const sceneTop = m.margin + brandHeight + title.height + m.gap;
  const sceneBottom = (panel ? panel.y : footerTop) - m.gap;
  return {
    width,
    height,
    scene: {
      x: m.margin,
      y: sceneTop,
      width: innerWidth,
      height: Math.max(1, sceneBottom - sceneTop),
      radius: m.radius,
    },
    panel,
    texts,
  };
}

/** As linhas do título a partir de `top`, e a altura que ocupam (0 sem título). */
function titleTexts(
  title: string | null,
  m: Metrics,
  innerWidth: number,
  top: number,
  measure: MeasureText,
): { height: number; texts: CardText[] } {
  if (title === null) return { height: 0, texts: [] };
  const font = cardFont(700, m.titleSize);
  const lines = wrapText(title, innerWidth, m.titleMaxLines, font, measure);
  const texts = lines.map((line, index) => ({
    text: line,
    x: m.margin,
    y: top + (index + 0.5) * m.titleLineHeight,
    font,
    color: CARD_COLORS.text,
  }));
  return { height: lines.length * m.titleLineHeight, texts };
}

/** "Veja em 3D em" e o link logo depois; link longo demais termina em "…". */
function footerTexts(
  link: string,
  m: Metrics,
  innerWidth: number,
  y: number,
  measure: MeasureText,
): CardText[] {
  const prefixFont = cardFont(500, m.linkSize);
  const linkFont = cardFont(700, m.linkSize);
  const prefixWidth = measure(CARD_LINK_PREFIX, prefixFont);
  return [
    { text: CARD_LINK_PREFIX, x: m.margin, y, font: prefixFont, color: CARD_COLORS.muted },
    {
      text: fitText(link, innerWidth - prefixWidth, linkFont, measure),
      x: m.margin + prefixWidth,
      y,
      font: linkFont,
      color: CARD_COLORS.accent,
    },
  ];
}

/** As linhas do painel, com posições relativas ao canto do painel. */
function layoutParts(
  parts: readonly CardPart[],
  m: Metrics,
  panelWidth: number,
  measure: MeasureText,
): { height: number; texts: CardText[] } | null {
  if (parts.length === 0) return null;
  const labelFont = cardFont(500, m.labelSize);
  const contentWidth = panelWidth - 2 * m.panelPadding;
  const labelColumn = Math.min(
    Math.max(...parts.map((part) => measure(part.label, labelFont))),
    contentWidth * MAX_LABEL_COLUMN,
  );
  const nameX = m.panelPadding + labelColumn + m.columnGap;
  const nameWidth = panelWidth - m.panelPadding - nameX;
  const { size: nameSize, lines: maxLines } = fittingNames(parts, m, nameWidth, measure);
  const nameFont = cardFont(600, nameSize);
  const nameLineHeight = Math.round((m.nameLineHeight * nameSize) / m.nameSize);

  const texts: CardText[] = [];
  let y = m.panelPadding;
  parts.forEach((part, index) => {
    if (index > 0) y += m.rowGap;
    const firstLine = y + nameLineHeight / 2;
    texts.push({
      text: fitText(part.label, labelColumn, labelFont, measure),
      x: m.panelPadding,
      y: firstLine,
      font: labelFont,
      color: CARD_COLORS.muted,
    });
    const lines = wrapText(part.name, nameWidth, maxLines, nameFont, measure);
    lines.forEach((line, lineIndex) => {
      texts.push({
        text: line,
        x: nameX,
        y: firstLine + lineIndex * nameLineHeight,
        font: nameFont,
        color: CARD_COLORS.text,
      });
    });
    y += Math.max(1, lines.length) * nameLineHeight;
  });
  return { height: y + m.panelPadding, texts };
}

/**
 * Fonte e linhas dos nomes, iguais na lista toda: o maior tamanho, de
 * `nameSize` até `minNameSize`, em que todos cabem inteiros numa linha; se
 * nem no menor cabem, o menor com até `nameMaxLines` linhas (o que nem assim
 * cabe termina em "…").
 */
function fittingNames(
  parts: readonly CardPart[],
  m: Metrics,
  nameWidth: number,
  measure: MeasureText,
): { size: number; lines: number } {
  for (let size = m.nameSize; size >= m.minNameSize; size -= 1) {
    const font = cardFont(600, size);
    if (parts.every((part) => fitsInLines(part.name, nameWidth, 1, font, measure))) {
      return { size, lines: 1 };
    }
  }
  return { size: m.minNameSize, lines: m.nameMaxLines };
}
