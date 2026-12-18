import type { Vec3 } from "./anchors";
import { toNanometer, type TopRect } from "./desks";
import type { SubjectBox } from "./framing-subject";
import type { SceneSurface } from "./slots";
import {
  WALL_SHELF_SIZE,
  wallShelfItemWidth,
  wallShelfSockets,
  type ShelfPlacement,
  type WallShelfSocket,
} from "./wall-shelf";

/**
 * Encaixes dos extras por funções puras: onde o próximo cabe em cada lado da
 * mesa (`deskSpot`), na prateleira (`shelfSpot`) e na parede (`wallSpot`),
 * a partir do que já está lá. `assembly-extras.ts` decide a ordem.
 */

/** Folga entre extras lado a lado e entre um extra e o que já está no tampo. */
export const EXTRA_GAP = 0.01;
/** Folga entre pôsteres e entre um pôster e o resto da parede. */
export const POSTER_GAP = 0.05;
/** Quantos extras cada superfície leva: na mesa, três de cada lado; na prateleira, quatro em cima e dois pendurados. */
export const SURFACE_CAPACITY: Readonly<Record<SceneSurface, number>> = {
  mesa: 6,
  prateleira: 6,
  chao: 2,
  parede: 3,
};
/** Extras de cada lado dos monitores. */
export const DESK_SIDE_CAPACITY = 3;
/** Objeto sobre a prateleira: até 0,18 m de fundo (docs/MODELOS_3D.md) e 0,47 m de altura. */
export const SHELF_ITEM_MAX = { depth: 0.18, height: 0.47 } as const;

/**
 * Por que um extra não aparece: `limite`, a cena já tem 12; `cheia`, a
 * superfície está com todos os encaixes ocupados; `sem_espaco`, sobram
 * encaixes, mas não o espaço; `grande`, o objeto não cabe na prateleira;
 * `sem_prateleira`, a cena está sem ela; `prateleira_fora`, ela não coube na
 * parede. Dos acessórios: `repetido`, a cena já mostra um desses (caixas de
 * som, microfone, webcam); `lados`, falta lugar de um dos lados dos
 * monitores para as caixas de som; `borda`, falta lugar na borda de trás
 * para o microfone; `sem_monitor`, a webcam não tem monitor; `barra_luz`, a
 * barra de luz ocupa o topo do monitor e não sobra lugar ao lado dela para a
 * webcam; `folhagem`, os ramos da planta pendente cairiam sobre um monitor,
 * o painel ou outra peça.
 */
export type ExtraBlocker =
  | "limite"
  | "cheia"
  | "sem_espaco"
  | "grande"
  | "sem_prateleira"
  | "prateleira_fora"
  | "repetido"
  | "lados"
  | "borda"
  | "sem_monitor"
  | "barra_luz"
  | "folhagem";

export type DeskSide = "esquerda" | "direita";

/** Onde os extras da mesa podem ficar. */
export interface DeskSpace {
  /** As partes do tampo (o principal e, na L, o braço). */
  tops: readonly TopRect[];
  topY: number;
  /** Centro do posto (x do `socket_monitor`): a esquerda e a direita contam a partir dele. */
  pivotX: number;
  /** As fileiras (z) de cada lado, na ordem em que enchem. */
  rows: Readonly<Record<DeskSide, readonly number[]>>;
}

interface Interval {
  min: number;
  max: number;
}

const EPSILON = 1e-9;

/**
 * Onde um extra (largura, altura e fundo) cabe num lado da mesa: na primeira
 * fileira do lado com lugar, o mais perto do centro do posto, sem cruzar o
 * que já está no tampo (com `EXTRA_GAP` de folga) nem passar da borda.
 * `null` se não cabe. Uma peça que flutua (o monitor no braço) só conta se o
 * extra chega à altura dela.
 */
export function deskSpot(
  [width, height, depth]: Vec3,
  side: DeskSide,
  space: DeskSpace,
  obstacles: readonly SubjectBox[],
): Vec3 | null {
  for (const z of space.rows[side]) {
    const zMin = z - depth / 2;
    const zMax = z + depth / 2;
    const ranges = space.tops
      .filter((top) => top.minZ <= zMin + EPSILON && top.maxZ >= zMax - EPSILON)
      .map((top) => ({ min: top.minX, max: top.maxX }));
    const blocked = obstacles
      .filter(
        (box) =>
          box.min[2] < zMax - EPSILON &&
          box.max[2] > zMin + EPSILON &&
          box.min[1] < space.topY + height - EPSILON &&
          box.max[1] > space.topY + EPSILON,
      )
      .map((box) => ({ min: box.min[0] - EXTRA_GAP, max: box.max[0] + EXTRA_GAP }));
    const x = nearestFree(width, space.pivotX, side === "direita" ? 1 : -1, ranges, blocked);
    if (x !== null) {
      return [toNanometer(x), space.topY, z];
    }
  }
  return null;
}

/**
 * O centro livre mais perto de `from` na direção (`1`, para a direita, com
 * o centro a partir de `from`; `-1`, para a esquerda): dentro de um dos
 * `ranges` e fora de todos os `blocked`. `null` se não há.
 */
export function nearestFree(
  width: number,
  from: number,
  direction: 1 | -1,
  ranges: readonly Interval[],
  blocked: readonly Interval[],
): number | null {
  const fits = (left: number) =>
    ranges.some((range) => left >= range.min - EPSILON && left + width <= range.max + EPSILON) &&
    blocked.every((block) => left + width <= block.min + EPSILON || left >= block.max - EPSILON);
  if (direction === 1) {
    const start = from - width / 2;
    const left = [start, ...blocked.map((block) => block.max), ...ranges.map((range) => range.min)]
      .filter((candidate) => candidate >= start - EPSILON)
      .sort((a, b) => a - b)
      .find(fits);
    return left === undefined ? null : left + width / 2;
  }
  const end = from + width / 2;
  const right = [end, ...blocked.map((block) => block.min), ...ranges.map((range) => range.max)]
    .filter((candidate) => candidate <= end + EPSILON)
    .sort((a, b) => b - a)
    .find((candidate) => fits(candidate - width));
  return right === undefined ? null : right - width / 2;
}

/** Os encaixes de cima da prateleira, da esquerda para a direita. */
export const SHELF_TOP_SOCKETS = ["socket_item_1", "socket_item_2", "socket_item_3", "socket_item_4"] as const;
/** Os de baixo, para o que fica pendurado. */
const SHELF_HANG_SOCKETS = ["socket_hang_left", "socket_hang_right"] as const;

export type ShelfMount = "topo" | "pendurado";

/** Um objeto posto na prateleira: a origem e os encaixes que ocupa. */
export interface ShelfSpot {
  position: Vec3;
  sockets: readonly WallShelfSocket[];
}

/**
 * Onde o objeto cabe na prateleira, com os encaixes `taken` já ocupados. Em
 * cima, no primeiro encaixe livre da esquerda (o mais largo que um encaixe
 * ocupa dois vizinhos, centrado entre eles), com até `SHELF_ITEM_MAX` de fundo
 * e de altura e sem passar do teto; pendurado, no primeiro gancho livre, com
 * o topo na face de baixo da prateleira. `grande` se o objeto não cabe em
 * nenhum lugar dela; `cheia` se os encaixes acabaram; `sem_espaco` se
 * sobram encaixes, mas não vizinhos.
 */
export function shelfSpot(
  [width, height, depth]: Vec3,
  mount: ShelfMount,
  shelf: ShelfPlacement,
  taken: ReadonlySet<WallShelfSocket>,
  ceiling: number,
): ShelfSpot | ExtraBlocker {
  const sockets = wallShelfSockets(shelf);
  const slotWidth = wallShelfItemWidth(shelf);
  const top = shelf.position[1] + WALL_SHELF_SIZE.thickness;
  if (depth > SHELF_ITEM_MAX.depth + EPSILON || height > SHELF_ITEM_MAX.height + EPSILON) {
    return "grande";
  }
  if (mount === "pendurado") {
    if (width > slotWidth + EPSILON) return "grande";
    const free = SHELF_HANG_SOCKETS.find((socket) => !taken.has(socket));
    if (free === undefined) return "cheia";
    const [x, y, z] = sockets[free];
    return { position: [x, toNanometer(y - height), toNanometer(z - depth / 2)], sockets: [free] };
  }
  const span = width <= slotWidth + EPSILON ? 1 : width <= 2 * slotWidth + EPSILON ? 2 : 0;
  if (span === 0 || top + height > ceiling + EPSILON) return "grande";
  const freeCount = SHELF_TOP_SOCKETS.filter((socket) => !taken.has(socket)).length;
  if (freeCount === 0) return "cheia";
  for (let index = 0; index + span <= SHELF_TOP_SOCKETS.length; index += 1) {
    const group = SHELF_TOP_SOCKETS.slice(index, index + span);
    if (group.every((socket) => !taken.has(socket))) {
      const xs = group.map((socket) => sockets[socket][0]);
      const [, y, z] = sockets[group[0] ?? "socket_item_1"];
      return { position: [toNanometer(xs.reduce((sum, x) => sum + x, 0) / xs.length), y, z], sockets: group };
    }
  }
  return "sem_espaco";
}

/** Retângulo na parede de fundo (x e y). */
export interface WallRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Onde um pôster (largura e altura, com a borda de baixo em `bottom`) cabe
 * na parede, perto de `from`: primeiro à direita, depois à esquerda, dentro
 * de `range` e longe (`POSTER_GAP`) de cada retângulo que cruza a faixa
 * dele. Devolve o x do centro, ou `null`.
 */
export function wallSpot(
  width: number,
  height: number,
  bottom: number,
  from: number,
  range: Interval,
  obstacles: readonly WallRect[],
): number | null {
  const blocked = obstacles
    .filter((rect) => rect.minY < bottom + height + POSTER_GAP - EPSILON && rect.maxY > bottom - POSTER_GAP + EPSILON)
    .map((rect) => ({ min: rect.minX - POSTER_GAP, max: rect.maxX + POSTER_GAP }));
  const right = nearestFree(width, from, 1, [range], blocked);
  const x = right ?? nearestFree(width, from, -1, [range], blocked);
  return x === null ? null : toNanometer(x);
}
