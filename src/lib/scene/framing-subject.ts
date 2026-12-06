import type { Vec3 } from "./anchors";
import { localBoxOf, type AssembledItem } from "./assembly-body";
import { DESK_LAYOUTS, DESK_TOP_Y, mainTopRect, type DeskModelId, type TopRect } from "./desks";
import type { SlotId } from "./slots";

/** Caixa alinhada aos eixos, no sistema do site, em metros. */
export interface SubjectBox {
  min: Vec3;
  max: Vec3;
}

/**
 * Peças que o card e a imagem do link nunca cortam, além da mesa: o
 * gabinete (na mesa ou no chão, com a GPU dentro), os monitores e a cadeira.
 * Extras (planta, luminária, pôster), periféricos e o quarto podem sair do
 * quadro.
 */
const FRAMED_SLOTS: ReadonlySet<SlotId> = new Set<SlotId>(["pc", "monitor", "cadeira"]);

/**
 * Folga em volta de cada caixa: a origem do modelo é o ponto de apoio, que
 * nem sempre é o centro da caixa (o encosto da `chair_gaming` deixa a caixa
 * 7 cm para trás do pistão).
 */
export const SUBJECT_PADDING = 0.05;

/**
 * As caixas do que o enquadramento do card mostra inteiro: a mesa (com o
 * braço da L) e as peças principais já montadas, com a posição, o giro, o
 * espelho e a escala de cada uma (o monitor em retrato fica de pé, o braço
 * do monitor na pose dele), mais a folga de `SUBJECT_PADDING`.
 */
export function framingBoxes(items: readonly AssembledItem[], desk: DeskModelId): SubjectBox[] {
  return [
    deskBox(desk),
    ...items.filter((item) => FRAMED_SLOTS.has(item.slot)).map(itemBox),
  ].map(padded);
}

/** Os oito cantos de cada caixa de `framingBoxes`: os pontos que o enquadramento projeta. */
export function framingSubject(items: readonly AssembledItem[], desk: DeskModelId): Vec3[] {
  return framingBoxes(items, desk).flatMap(boxCorners);
}

export function boxCorners({ min, max }: SubjectBox): Vec3[] {
  const corners: Vec3[] = [];
  for (const x of [min[0], max[0]]) {
    for (const y of [min[1], max[1]]) {
      for (const z of [min[2], max[2]]) corners.push([x, y, z]);
    }
  }
  return corners;
}

function deskBox(desk: DeskModelId): SubjectBox {
  const layout = DESK_LAYOUTS[desk];
  const [x, , z] = layout.origin;
  const rects: TopRect[] = [mainTopRect(layout)];
  if (layout.arm) {
    const { minX, maxX, minZ, maxZ } = layout.arm;
    rects.push({ minX: x + minX, maxX: x + maxX, minZ: z + minZ, maxZ: z + maxZ });
  }
  return {
    min: [Math.min(...rects.map((rect) => rect.minX)), 0, Math.min(...rects.map((rect) => rect.minZ))],
    max: [Math.max(...rects.map((rect) => rect.maxX)), DESK_TOP_Y, Math.max(...rects.map((rect) => rect.maxZ))],
  };
}

/** A caixa da peça como a cena a desenha: espelho em X, giro em Y e, por fim, a posição. */
export function itemBox(item: AssembledItem): SubjectBox {
  return placedBox(item, localBoxOf(item.body));
}

/**
 * Uma caixa relativa à origem da peça (centro e medidas), no mundo: espelho
 * em X, giro em Y e a posição da peça. Serve para uma parte dela (o braço do
 * microfone, os ramos da planta pendente).
 */
export function placedBox(
  { position, rotationY, mirrorX }: Pick<AssembledItem, "position" | "rotationY" | "mirrorX">,
  { center, size }: { center: Vec3; size: Vec3 },
): SubjectBox {
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  const corners = boxCorners({
    min: [center[0] - size[0] / 2, center[1] - size[1] / 2, center[2] - size[2] / 2],
    max: [center[0] + size[0] / 2, center[1] + size[1] / 2, center[2] + size[2] / 2],
  }).map(([cornerX, y, z]): Vec3 => {
    const x = mirrorX ? -cornerX : cornerX;
    return [position[0] + x * cos + z * sin, position[1] + y, position[2] - x * sin + z * cos];
  });
  return boundsOf(corners);
}

function boundsOf(points: readonly Vec3[]): SubjectBox {
  const axis = (index: 0 | 1 | 2) => points.map((point) => point[index]);
  return {
    min: [Math.min(...axis(0)), Math.min(...axis(1)), Math.min(...axis(2))],
    max: [Math.max(...axis(0)), Math.max(...axis(1)), Math.max(...axis(2))],
  };
}

function padded({ min, max }: SubjectBox): SubjectBox {
  return {
    min: [min[0] - SUBJECT_PADDING, Math.max(0, min[1] - SUBJECT_PADDING), min[2] - SUBJECT_PADDING],
    max: [max[0] + SUBJECT_PADDING, max[1] + SUBJECT_PADDING, max[2] + SUBJECT_PADDING],
  };
}
