import type { Camera } from "three";
import type { Vec3 } from "@/lib/scene/anchors";
import type { SlotGroupId } from "@/lib/scene/slots";
import type { StageInsets } from "@/lib/ui/stage-insets";
import { projectToScreen, type ScreenPoint } from "./camera";
import type {
  Box3D,
  MarkerProjection,
  MarkerProjections,
  ScreenRect,
  SlotMarkerModel,
} from "./markers";

export interface BoxSize {
  width: number;
  height: number;
}

/**
 * Como o marcador aparece:
 * - `dot`: indicador pequeno do grupo preenchido, sem texto;
 * - `plus`: só o "+" do grupo vazio, na cena estreita;
 * - `label`: a etiqueta inteira, com o texto.
 */
export type MarkerDisplay = "dot" | "plus" | "label";

interface DisplayState {
  filled: boolean;
  /** Escolhido no painel. */
  selected: boolean;
  /** Sob o ponteiro ou com foco de teclado. */
  highlighted: boolean;
  /** Cena estreita (celular): os vazios mostram só o "+". */
  compact: boolean;
}

/**
 * Em repouso: o escolhido mostra o nome; o preenchido recolhe num ponto e o
 * vazio convida a adicionar (só o "+" na cena estreita).
 */
export function restingDisplay({ filled, selected, compact }: Omit<DisplayState, "highlighted">): MarkerDisplay {
  if (selected) {
    return "label";
  }
  if (filled) {
    return "dot";
  }
  return compact ? "plus" : "label";
}

/** O ponteiro e o foco de teclado abrem a etiqueta inteira. */
export function shownDisplay(state: DisplayState): MarkerDisplay {
  return state.highlighted ? "label" : restingDisplay(state);
}

/** Cena mais estreita que isto (em px) recolhe os vazios no "+". */
export const COMPACT_SCENE_WIDTH = 576;

/**
 * As faixas do canvas cobertas pela interface (cabeçalho, painéis, gaveta,
 * rodapé), como obstáculos: um marcador ali ficaria por baixo dela.
 */
export function coveredRects(insets: StageInsets, viewport: BoxSize): ScreenRect[] {
  const { width, height } = viewport;
  const rects: ScreenRect[] = [
    { left: 0, top: 0, right: width, bottom: insets.top },
    { left: 0, top: height - insets.bottom, right: width, bottom: height },
    { left: 0, top: 0, right: insets.left, bottom: height },
    { left: width - insets.right, top: 0, right: width, bottom: height },
  ];
  return rects.filter((rect) => rect.right > rect.left && rect.bottom > rect.top);
}

/** Largura que sobra para a cena entre os painéis: é ela que decide a cena estreita. */
export function freeSceneWidth(insets: StageInsets, viewport: BoxSize): number {
  return Math.max(0, viewport.width - insets.left - insets.right);
}

/** Medidas em pixels; o CSS recebe as mesmas pelo style da camada de rótulos. */
export interface MarkerMetrics {
  /** Diâmetro do indicador do grupo preenchido. */
  dot: number;
  /** Diâmetro do ponto de cor dentro do indicador. */
  pip: number;
  /** Diâmetro do "+" do grupo vazio na cena estreita. */
  plus: number;
  /** Altura da etiqueta. */
  labelHeight: number;
  /** Respiro da etiqueta antes do ícone e depois do texto. */
  padStart: number;
  padEnd: number;
  /** Menor área de toque; dois marcadores não dividem a mesma. */
  hit: number;
}

export const MARKER_METRICS: Readonly<Record<"fine" | "coarse", MarkerMetrics>> = {
  fine: { dot: 18, pip: 6, plus: 24, labelHeight: 26, padStart: 8, padEnd: 12, hit: 24 },
  // Toque: indicador maior e área de 44 px, sem depender de hover.
  coarse: { dot: 28, pip: 10, plus: 32, labelHeight: 32, padStart: 12, padEnd: 16, hit: 44 },
};

/** Largura do ícone da etiqueta ("+" ou o ponto) e o vão até o texto. */
export const LABEL_ICON = 10;
export const LABEL_ICON_GAP = 6;
/** As duas bordas de 1 px e uma sobra para o arredondamento da fonte. */
const LABEL_EXTRA = 4;

/** Tamanho visível do marcador; `textWidth` é a largura do texto da etiqueta. */
export function markerSize(display: MarkerDisplay, metrics: MarkerMetrics, textWidth: number): BoxSize {
  if (display === "dot") {
    return { width: metrics.dot, height: metrics.dot };
  }
  if (display === "plus") {
    return { width: metrics.plus, height: metrics.plus };
  }
  const chrome = metrics.padStart + LABEL_ICON + LABEL_ICON_GAP + metrics.padEnd + LABEL_EXTRA;
  return { width: Math.ceil(textWidth) + chrome, height: metrics.labelHeight };
}

/** Folga entre a silhueta da peça (ou outro marcador) e o marcador, em px. */
export const MARKER_GAP = 6;

/** Lado do marcador encostado no ponto de apoio: em `above`, a borda de baixo. */
export type MarkerSide = "above" | "below" | "left" | "right";

export interface MarkerSpot {
  /** Ponto de apoio, em px do canvas. */
  x: number;
  y: number;
  /** A etiqueta cresce a partir daqui para o lado oposto, sem voltar sobre a peça. */
  side: MarkerSide;
  /** Caixa visível em repouso. */
  rect: ScreenRect;
}

export interface MarkerRequest {
  groupId: SlotGroupId;
  projection: MarkerProjection;
  /** Tamanho visível em repouso. */
  size: BoxSize;
  /** Menor área de toque. */
  hit: number;
  /** Menor vai primeiro e escolhe o melhor lugar. */
  priority: number;
}

export type MarkerSpots = Partial<Record<SlotGroupId, MarkerSpot>>;

/** Peso de sobrepor outro marcador, contra o de cobrir uma peça. */
const HARD_PENALTY = 1000;
/** Marcador cortado pela borda: pior que encostar a área de toque na de outro. */
const OUTSIDE_PENALTY = 3 * HARD_PENALTY;
/** Peso da área de toque cortada pela borda do canvas. */
const EDGE_PENALTY = 1;
/** Disco do grupo vazio, como obstáculo para as etiquetas dos outros, em px. */
const BASE_DISC = 14;

export function rectAt(x: number, y: number, side: MarkerSide, size: BoxSize): ScreenRect {
  const { width, height } = size;
  switch (side) {
    case "above":
      return { left: x - width / 2, right: x + width / 2, top: y - height, bottom: y };
    case "below":
      return { left: x - width / 2, right: x + width / 2, top: y, bottom: y + height };
    case "left":
      return { left: x - width, right: x, top: y - height / 2, bottom: y + height / 2 };
    case "right":
      return { left: x, right: x + width, top: y - height / 2, bottom: y + height / 2 };
  }
}

export function overlapArea(a: ScreenRect, b: ScreenRect): number {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

function inflate(rect: ScreenRect, by: number): ScreenRect {
  return { left: rect.left - by, top: rect.top - by, right: rect.right + by, bottom: rect.bottom + by };
}

/** Caixa da área de toque, centrada na visível. */
function hitRect(rect: ScreenRect, hit: number): ScreenRect {
  const grow = (size: number) => Math.max(0, (hit - size) / 2);
  return {
    left: rect.left - grow(rect.right - rect.left),
    right: rect.right + grow(rect.right - rect.left),
    top: rect.top - grow(rect.bottom - rect.top),
    bottom: rect.bottom + grow(rect.bottom - rect.top),
  };
}

function areaOutside(rect: ScreenRect, viewport: BoxSize): number {
  const total = (rect.right - rect.left) * (rect.bottom - rect.top);
  const inside = overlapArea(rect, { left: 0, top: 0, right: viewport.width, bottom: viewport.height });
  return total - inside;
}

interface Candidate {
  x: number;
  y: number;
  side: MarkerSide;
}

/**
 * Lugares a tentar, do preferido ao último recurso. Com peça: acima da
 * silhueta, com folga; depois mais acima, ao lado e embaixo, sempre fora
 * dela. Sem peça: no ponto preferido acima do encaixe (a linha liga os
 * dois) e em volta dele, sempre fora do disco.
 */
export function candidateSpots(projection: MarkerProjection, size: BoxSize): Candidate[] {
  const step = size.height + MARKER_GAP;
  const slide = size.width / 2 + MARKER_GAP;
  const { own, label, base } = projection;
  if (own) {
    const x = Math.min(Math.max(label.x, own.left), own.right);
    const above = Math.min(label.y, own.top - MARKER_GAP);
    const besideTop = own.top + Math.min(size.height, own.bottom - own.top) / 2;
    const besideMiddle = (own.top + own.bottom) / 2;
    return [
      { x, y: above, side: "above" },
      { x: x - slide, y: above, side: "above" },
      { x: x + slide, y: above, side: "above" },
      { x, y: above - step, side: "above" },
      { x: own.right + MARKER_GAP, y: besideTop, side: "right" },
      { x: own.left - MARKER_GAP, y: besideTop, side: "left" },
      { x: own.right + MARKER_GAP, y: besideMiddle, side: "right" },
      { x: own.left - MARKER_GAP, y: besideMiddle, side: "left" },
      { x, y: own.bottom + MARKER_GAP, side: "below" },
    ];
  }
  const clearOfDisc = BASE_DISC / 2 + MARKER_GAP;
  const lowest = base.y - clearOfDisc;
  return [
    { x: label.x, y: Math.min(label.y, lowest), side: "above" },
    { x: label.x, y: Math.min(label.y - step, lowest), side: "above" },
    { x: label.x - slide, y: Math.min(label.y, lowest), side: "above" },
    { x: label.x + slide, y: Math.min(label.y, lowest), side: "above" },
    { x: label.x, y: Math.min((label.y + base.y) / 2, lowest), side: "above" },
    { x: label.x + clearOfDisc, y: label.y, side: "right" },
    { x: label.x - clearOfDisc, y: label.y, side: "left" },
    { x: label.x + clearOfDisc, y: (label.y + base.y) / 2, side: "right" },
    { x: label.x - clearOfDisc, y: (label.y + base.y) / 2, side: "left" },
    { x: base.x, y: base.y + clearOfDisc, side: "below" },
  ];
}

/**
 * Põe os marcadores no quadro, um por vez pela prioridade: cada um fica no
 * primeiro lugar que não cobre a própria peça e, se der, nem outro marcador,
 * nem os controles da cena (`blocked`), nem a borda do canvas, nem as outras
 * peças. A silhueta da própria peça é regra dura; o resto escolhe o lugar
 * que menos cobre.
 */
export function placeMarkers(
  requests: readonly MarkerRequest[],
  viewport: BoxSize,
  blocked: readonly ScreenRect[] = [],
): MarkerSpots {
  const ordered = [...requests].sort((a, b) => a.priority - b.priority);
  const spots: MarkerSpots = {};
  const taken: ScreenRect[] = [];
  for (const request of ordered) {
    const obstacles = obstaclesFor(request, requests);
    const avoid = [...taken, ...blocked];
    let best: { spot: MarkerSpot; score: number } | null = null;
    for (const candidate of candidateSpots(request.projection, request.size)) {
      const rect = rectAt(candidate.x, candidate.y, candidate.side, request.size);
      const score = scoreOf(rect, request, obstacles, avoid, viewport);
      if (score < (best?.score ?? Number.POSITIVE_INFINITY)) {
        best = { spot: { ...candidate, rect }, score };
      }
      if (score === 0) {
        break;
      }
    }
    if (best) {
      spots[request.groupId] = best.spot;
      taken.push(hitRect(best.spot.rect, request.hit));
    }
  }
  return spots;
}

/** Peças dos outros grupos (e as do próprio que o marcador não aponta) e discos vazios. */
function obstaclesFor(request: MarkerRequest, requests: readonly MarkerRequest[]): ScreenRect[] {
  const { own } = request.projection;
  const obstacles = requests.flatMap(({ groupId, projection }) =>
    groupId === request.groupId
      ? projection.items.filter((item) => !own || overlapArea(item, own) === 0)
      : projection.items,
  );
  for (const other of requests) {
    if (other.groupId !== request.groupId && other.projection.own === null) {
      const { x, y } = other.projection.base;
      const half = BASE_DISC / 2;
      obstacles.push({ left: x - half, top: y - half, right: x + half, bottom: y + half });
    }
  }
  return obstacles;
}

function scoreOf(
  rect: ScreenRect,
  request: MarkerRequest,
  obstacles: readonly ScreenRect[],
  /** Outros marcadores e controles da cena: não dividem a área de toque. */
  avoid: readonly ScreenRect[],
  viewport: BoxSize,
): number {
  const { own } = request.projection;
  if (own && overlapArea(rect, inflate(own, MARKER_GAP - 1)) > 0) {
    return Number.POSITIVE_INFINITY;
  }
  const hit = hitRect(rect, request.hit);
  // O canvas corta o que passa da borda: o marcador visível não pode; a área
  // de toque, de preferência também, mas antes isso que dividi-la com outro.
  let score = OUTSIDE_PENALTY * areaOutside(rect, viewport) + EDGE_PENALTY * areaOutside(hit, viewport);
  for (const other of avoid) {
    score += HARD_PENALTY * overlapArea(inflate(hit, MARKER_GAP / 2), other);
  }
  for (const obstacle of obstacles) {
    score += overlapArea(rect, obstacle);
  }
  return score;
}

/** Anel de foco em volta da etiqueta (SlotLabels.module.css), em px. */
export const FOCUS_RING = 6;

/**
 * Quanto a etiqueta aberta (no hover, no foco) anda para caber no canvas,
 * com o anel de foco: ela cresce a partir do lugar calculado em repouso e,
 * perto da borda, a camada a cortaria (ou a interface por cima a cobriria:
 * `insets`). Fora da borda, não anda.
 */
export function openShift(
  spot: MarkerSpot,
  openSize: BoxSize,
  viewport: BoxSize,
  insets: StageInsets = { top: 0, right: 0, bottom: 0, left: 0 },
): ScreenPoint {
  const rect = rectAt(spot.x, spot.y, spot.side, openSize);
  const shiftInto = (start: number, end: number, low: number, high: number) => {
    const intoStart = Math.max(0, low + FOCUS_RING - start);
    // Mais larga que o espaço: fica presa à borda do começo.
    return intoStart > 0 ? intoStart : Math.min(0, high - FOCUS_RING - end);
  };
  return {
    x: shiftInto(rect.left, rect.right, insets.left, viewport.width - insets.right),
    y: shiftInto(rect.top, rect.bottom, insets.top, viewport.height - insets.bottom),
  };
}

/** Folga em volta da caixa de cada peça, para a silhueta que sai dela (encosto da cadeira). */
const BOX_PADDING = 0.04;

/** Caixa na tela que envolve a caixa 3D: os oito cantos projetados. */
export function projectBox(box: Box3D, project: (point: Vec3) => ScreenPoint): ScreenRect {
  const [x0, y0, z0] = box.min;
  const [x1, y1, z1] = box.max;
  const rect = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const x of [x0 - BOX_PADDING, x1 + BOX_PADDING]) {
    for (const y of [y0, y1]) {
      for (const z of [z0 - BOX_PADDING, z1 + BOX_PADDING]) {
        const point = project([x, y, z]);
        rect.left = Math.min(rect.left, point.x);
        rect.right = Math.max(rect.right, point.x);
        rect.top = Math.min(rect.top, point.y);
        rect.bottom = Math.max(rect.bottom, point.y);
      }
    }
  }
  return rect;
}

function unionOf(rects: readonly ScreenRect[]): ScreenRect | null {
  if (rects.length === 0) {
    return null;
  }
  return {
    left: Math.min(...rects.map((rect) => rect.left)),
    top: Math.min(...rects.map((rect) => rect.top)),
    right: Math.max(...rects.map((rect) => rect.right)),
    bottom: Math.max(...rects.map((rect) => rect.bottom)),
  };
}

/** Leva os marcadores (encaixe, ponto preferido e peças) para pixels do canvas. */
export function projectMarkers(
  markers: readonly SlotMarkerModel[],
  camera: Camera,
  size: BoxSize,
): MarkerProjections {
  const project = (point: Vec3) => projectToScreen(point, camera, size);
  const projections: MarkerProjections = {};
  for (const marker of markers) {
    projections[marker.groupId] = {
      base: project(marker.placement.position),
      label: project(marker.labelPosition),
      own: unionOf(marker.ownBoxes.map((box) => projectBox(box, project))),
      items: marker.itemBoxes.map((box) => projectBox(box, project)),
    };
  }
  return projections;
}
