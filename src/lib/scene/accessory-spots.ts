import { centerAndSize, HANGING_FOLIAGE, MIC_ARM_PARTS } from "@/lib/models/accessory-models";
import { isMonitorModelId, MONITOR_CURVE_RADIUS, type MonitorModelId } from "@/lib/models/monitor-models";
import type { SlotAnchor, Vec3 } from "./anchors";
import { boxSizeOf, sizeOf, type AssembledItem, type ItemBody } from "./assembly-body";
import { toNanometer, type TopRect } from "./desks";
import { EXTRA_GAP, nearestFree, SHELF_TOP_SOCKETS, type ExtraBlocker } from "./extra-layout";
import { itemBox, placedBox, type SubjectBox } from "./framing-subject";
import { wallShelfItemWidth, wallShelfSockets, type ShelfPlacement, type WallShelfSocket } from "./wall-shelf";

/**
 * Os lugares próprios dos acessórios da rodada 3b, por funções puras: o par
 * de caixas de som ao lado dos monitores, o microfone na borda de trás, a
 * webcam (e a barra de luz) no topo do monitor 1 e a planta pendente na
 * prateleira.
 * `assembly-extras.ts` decide a ordem.
 */

/** Folga entre cada caixa de som e o conjunto de monitores (ou o braço deles). */
export const SPEAKER_GAP = 0.02;
/** Giro do microfone para o centro do posto: +15° à esquerda (a ponta vai para +X), -15° à direita. */
export const MIC_ARM_TURN = (15 * Math.PI) / 180;

const EPSILON = 1e-9;

/**
 * O conjunto de monitores (e o braço deles) no tampo: as caixas das peças
 * desenhadas; sem monitor, a do monitor-base no `socket_monitor`, para as
 * caixas de som e o microfone não mudarem de lugar quando o monitor chega.
 */
export function monitorSetBoxes(monitors: readonly AssembledItem[], monitorAnchor: SlotAnchor): SubjectBox[] {
  if (monitors.length > 0) return monitors.map(itemBox);
  const [width, height, depth] = boxSizeOf("monitor");
  const [x, y, z] = monitorAnchor.position;
  return [{ min: [x - width / 2, y, z - depth / 2], max: [x + width / 2, y + height, z + depth / 2] }];
}

/** O que a mesa oferece aos acessórios. */
export interface AccessorySpace {
  /** As partes do tampo (o principal e, na L, o braço). */
  tops: readonly TopRect[];
  /** O tampo principal: a borda de trás dele segura o microfone. */
  top: TopRect;
  topY: number;
  /** Centro do posto (x do `socket_monitor`). */
  pivotX: number;
  /** A fileira dos monitores (z do `socket_monitor`): a das caixas de som. */
  rowZ: number;
}

/** As duas caixas de som do par: a da direita espelhada em X (o modelo é simétrico). */
export interface SpeakerPair {
  left: Vec3;
  right: Vec3;
}

/**
 * Uma caixa de som de cada lado do conjunto de monitores (`set`), na fileira
 * dele, a `SPEAKER_GAP` da borda: cada uma inteira num tampo e sem cruzar
 * nada (`obstacles`, com `EXTRA_GAP` de folga). `null` se um dos lados não
 * tem lugar (o gabinete na mesa, a borda do tampo).
 */
export function speakerPairSpots(
  body: ItemBody,
  set: readonly SubjectBox[],
  space: AccessorySpace,
  obstacles: readonly SubjectBox[],
): SpeakerPair | null {
  const [width] = sizeOf(body);
  const left = Math.min(...set.map((box) => box.min[0])) - SPEAKER_GAP - width / 2;
  const right = Math.max(...set.map((box) => box.max[0])) + SPEAKER_GAP + width / 2;
  const pair: SpeakerPair = {
    left: [toNanometer(left), space.topY, space.rowZ],
    right: [toNanometer(right), space.topY, space.rowZ],
  };
  const fits = (position: Vec3, mirrorX: boolean) => {
    const box = itemBoxAt(body, position, 0, mirrorX);
    return onTops(box, space.tops) && obstacles.every((obstacle) => !crosses(box, obstacle));
  };
  return fits(pair.left, false) && fits(pair.right, true) ? pair : null;
}

/** Onde o microfone fica: a origem (no grampo) e o giro. */
export interface MicSpot {
  position: Vec3;
  rotationY: number;
}

/**
 * O grampo do microfone na borda de trás do tampo principal, ao lado do
 * conjunto de monitores: primeiro à esquerda (girado para o centro), o mais
 * perto do posto que as duas partes dele (`MIC_ARM_PARTS`) não cruzem nada;
 * sem lugar, à direita. O braço nunca fica atrás do monitor: o monitor é um
 * dos `obstacles`. `null` se nenhum lado tem lugar.
 */
export function micArmSpot(space: AccessorySpace, obstacles: readonly SubjectBox[]): MicSpot | null {
  for (const side of [-1, 1] as const) {
    const rotationY = side === -1 ? MIC_ARM_TURN : -MIC_ARM_TURN;
    const z = space.top.minZ;
    const parts = micPartBoxes({ position: [0, space.topY, z], rotationY, mirrorX: false });
    const minX = Math.min(...parts.map((part) => part.min[0]));
    const maxX = Math.max(...parts.map((part) => part.max[0]));
    const range = { min: space.top.minX - minX, max: space.top.maxX - maxX };
    const blocked = obstacles.flatMap((obstacle) =>
      parts
        .filter((part) => crossesYZ(part, obstacle))
        .map((part) => ({ min: obstacle.min[0] - EXTRA_GAP - part.max[0], max: obstacle.max[0] + EXTRA_GAP - part.min[0] })),
    );
    const x = range.min > range.max + EPSILON ? null : nearestFree(0, space.pivotX, side, [range], blocked);
    if (x !== null) return { position: [toNanometer(x), space.topY, z], rotationY };
  }
  return null;
}

/** As partes do microfone posto, no mundo: o que os outros extras evitam. */
export function micPartBoxes(placement: Pick<AssembledItem, "position" | "rotationY" | "mirrorX">): SubjectBox[] {
  return MIC_ARM_PARTS.map((part) => placedBox(placement, centerAndSize(part)));
}

/** Ponto de apoio no topo de cada monitor da família, sem escala, em paisagem (STYLE_KIT, barra de luz). */
const TOP_SUPPORT_Y: Readonly<Record<MonitorModelId, number>> = {
  monitor_27_flat: 0.4657,
  monitor_27_curved: 0.4657,
  monitor_ultrawide_flat: 0.463,
  monitor_ultrawide_curved: 0.463,
  monitor_superwide_curved: 0.4665,
};
/** Profundidade do ponto de apoio, a mesma em todos (no curvo, até 0,7 mm a mais). */
const TOP_SUPPORT_Z = 0.007;

/**
 * O ponto de apoio no topo do monitor, relativo à origem dele e sem o giro:
 * o centro da borda de cima, no meio da espessura (y × escala y). Em retrato,
 * o centro da borda que fica em cima. Na caixa genérica, o topo dela.
 */
export function monitorTopSupport(body: ItemBody): Vec3 {
  if (body.kind === "box") {
    return [body.center[0], body.center[1] + body.size[1] / 2, body.center[2]];
  }
  const id = body.model.id;
  if (!isMonitorModelId(id)) return [0, sizeOf(body)[1], 0];
  if (body.portrait) return [0, sizeOf(body)[1], TOP_SUPPORT_Z];
  return [0, toNanometer(TOP_SUPPORT_Y[id] * body.scale[1]), TOP_SUPPORT_Z];
}

/**
 * Um ponto no topo do monitor, com o giro dele: o ponto de apoio
 * (`monitorTopSupport`), onde vão a barra de luz e a webcam, ou `shiftX` ao
 * longo da borda de cima (a webcam ao lado da barra). No monitor curvo, a
 * borda vem para a frente longe do centro: o ponto acompanha a curva e gira
 * com ela, para o grampo abraçar o painel ali.
 */
export function monitorTopAnchor(monitor: AssembledItem, shiftX = 0): SlotAnchor {
  const [x, y, z] = monitorTopSupport(monitor.body);
  const curve = topEdgeCurve(monitor.body, shiftX);
  const along = x + shiftX;
  const depth = z + curve.forward;
  const cos = Math.cos(monitor.rotationY);
  const sin = Math.sin(monitor.rotationY);
  const [px, py, pz] = monitor.position;
  return {
    position: [
      toNanometer(px + along * cos + depth * sin),
      toNanometer(py + y),
      toNanometer(pz - along * sin + depth * cos),
    ],
    rotationY: monitor.rotationY + curve.turn,
    surface: "desk",
  };
}

const STRAIGHT_EDGE = { forward: 0, turn: 0 } as const;

/**
 * Quanto a borda de cima do monitor curvo vem para a frente a `shiftX` do
 * centro (a flecha do arco; o raio é do modelo sem escala e só o x escala)
 * e o giro da borda ali. Reto (plano, retrato, caixa ou no centro): nada.
 */
function topEdgeCurve(body: ItemBody, shiftX: number): { forward: number; turn: number } {
  if (shiftX === 0 || body.kind !== "model" || body.portrait || !isMonitorModelId(body.model.id)) {
    return STRAIGHT_EDGE;
  }
  const radius = MONITOR_CURVE_RADIUS[body.model.id];
  if (radius === undefined) return STRAIGHT_EDGE;
  const scaleX = body.scale[0];
  const local = Math.min(Math.abs(shiftX) / scaleX, radius);
  const depth = Math.sqrt(radius * radius - local * local);
  const slope = depth > 0 ? local / depth / scaleX : Number.POSITIVE_INFINITY;
  return { forward: toNanometer(radius - depth), turn: -Math.sign(shiftX) * Math.atan(slope) };
}

/** A planta pendente num encaixe de cima da prateleira. */
export interface HangingSpot {
  position: Vec3;
  socket: WallShelfSocket;
  /** Na metade esquerda, espelhada: os ramos caem para fora. */
  mirrorX: boolean;
}

/** Os encaixes de cima na ordem da planta pendente: as pontas primeiro, longe dos monitores. */
const HANGING_ORDER: readonly WallShelfSocket[] = [
  SHELF_TOP_SOCKETS[0],
  SHELF_TOP_SOCKETS[3],
  SHELF_TOP_SOCKETS[1],
  SHELF_TOP_SOCKETS[2],
];

/**
 * A planta pendente (vaso de largura `potWidth`) num encaixe de cima livre,
 * com os ramos (`HANGING_FOLIAGE`) caindo à frente da borda sem passar, vistos
 * de frente, sobre nada que não esteja inteiro à frente deles (`obstacles`:
 * monitores, o painel hexagonal, as outras peças). `grande` se o vaso não
 * cabe num encaixe; `cheia` sem encaixe livre; `folhagem` se em todos os
 * livres os ramos cruzariam alguma coisa.
 */
export function hangingPlantSpot(
  potWidth: number,
  shelf: ShelfPlacement,
  taken: ReadonlySet<WallShelfSocket>,
  obstacles: readonly SubjectBox[],
): HangingSpot | ExtraBlocker {
  if (potWidth > wallShelfItemWidth(shelf) + EPSILON) return "grande";
  const free = HANGING_ORDER.filter((socket) => !taken.has(socket));
  if (free.length === 0) return "cheia";
  const sockets = wallShelfSockets(shelf);
  for (const socket of free) {
    const position = sockets[socket];
    const mirrorX = position[0] < shelf.position[0] - EPSILON;
    const foliage = HANGING_FOLIAGE.map((band) => placedBox({ position, rotationY: 0, mirrorX }, centerAndSize(band)));
    const clear = foliage.every((band) => obstacles.every((obstacle) => !coversFromFront(band, obstacle)));
    if (clear) return { position, socket, mirrorX };
  }
  return "folhagem";
}

/** A caixa do corpo posto em `position`. */
function itemBoxAt(body: ItemBody, position: Vec3, rotationY: number, mirrorX: boolean): SubjectBox {
  return itemBox({ key: "", slot: "extra", position, rotationY, mirrorX, body });
}

function onTops(box: SubjectBox, tops: readonly TopRect[]): boolean {
  return tops.some(
    (top) =>
      box.min[0] >= top.minX - EPSILON &&
      box.max[0] <= top.maxX + EPSILON &&
      box.min[2] >= top.minZ - EPSILON &&
      box.max[2] <= top.maxZ + EPSILON,
  );
}

/** As caixas se cruzam (encostar não conta), com `EXTRA_GAP` de folga em x e z. */
function crosses(a: SubjectBox, b: SubjectBox): boolean {
  return (
    a.min[0] < b.max[0] + EXTRA_GAP - EPSILON &&
    a.max[0] > b.min[0] - EXTRA_GAP + EPSILON &&
    crossesYZ(a, b)
  );
}

/** As caixas se cruzam na altura e, com `EXTRA_GAP` de folga, na profundidade. */
function crossesYZ(a: SubjectBox, b: SubjectBox): boolean {
  return (
    a.min[1] < b.max[1] - EPSILON &&
    a.max[1] > b.min[1] + EPSILON &&
    a.min[2] < b.max[2] + EXTRA_GAP - EPSILON &&
    a.max[2] > b.min[2] - EXTRA_GAP + EPSILON
  );
}

/** Vistos de frente, os ramos passam sobre a peça (ou por dentro dela), que não está inteira à frente deles. */
function coversFromFront(foliage: SubjectBox, obstacle: SubjectBox): boolean {
  return (
    obstacle.min[2] < foliage.max[2] - EPSILON &&
    foliage.min[0] < obstacle.max[0] - EPSILON &&
    foliage.max[0] > obstacle.min[0] + EPSILON &&
    foliage.min[1] < obstacle.max[1] - EPSILON &&
    foliage.max[1] > obstacle.min[1] + EPSILON
  );
}
