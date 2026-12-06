import { CATEGORY_IDS } from "@/lib/catalog/categories";
import type { ModelManifest } from "@/lib/models/manifest";
import { ROOM, type AnchorSurface, type DeskAnchors, type SlotAnchor, type Vec3 } from "./anchors";
import {
  boxSizeOf,
  placed,
  resolveBody,
  sizeOf,
  withColor,
  type AssembledItem,
  type ItemBody,
  type ItemOf,
  type ProductLookup,
} from "./assembly-body";
import { DESK_LAYOUTS, onDesk, toNanometer, type DeskModelId, type TopRect } from "./desks";
import { EXTRA_PLACEMENTS, extraRuleOf, extraSurfaceOf, isExtraCategory, type ExtraCategoryId } from "./edit";
import {
  DESK_SIDE_CAPACITY,
  EXTRA_GAP,
  SHELF_ITEM_MAX,
  SURFACE_CAPACITY,
  deskSpot,
  shelfSpot,
  wallSpot,
  type DeskSide,
  type DeskSpace,
  type ExtraBlocker,
  type WallRect,
} from "./extra-layout";
import { itemBox, type SubjectBox } from "./framing-subject";
import type { GlowDecal } from "./led-strips";
import type { Scene } from "./schema";
import { SCENE_SURFACES, SLOTS, type SceneSurface } from "./slots";
import {
  HEX_PANEL_SIZE,
  WALL_SHELF_SIZE,
  type PanelPlacement,
  type ShelfPlacement,
  type WallShelfSocket,
} from "./wall-shelf";

/** Folga entre o 1º extra da mesa e a borda esquerda do(s) monitor(es). */
export const DESK_EXTRA_GAP = EXTRA_GAP;
/** Folga até a parede da esquerda (a da janela), para a planta e os pôsteres. */
const SIDE_WALL_GAP = 0.05;
/** O decalque mais longe que isso da parede de fundo não está nela. */
const ON_BACK_WALL = 0.01;

/** O ponto do marcador de cada superfície da cena (a prateleira é um tampo). */
const ANCHOR_SURFACES: Readonly<Record<SceneSurface, AnchorSurface>> = {
  mesa: "desk",
  prateleira: "desk",
  chao: "floor",
  parede: "wall",
};

const EXTRA_CATEGORY_IDS = CATEGORY_IDS.filter(isExtraCategory);

/** A maior caixa das categorias que vão para a superfície sem escolha: o tamanho que o marcador reserva. */
function widestDefaultBox(superficie: SceneSurface): Vec3 | null {
  const boxes = EXTRA_CATEGORY_IDS.filter((categoria) => EXTRA_PLACEMENTS[categoria].padrao === superficie).map(
    (categoria) => boxSizeOf(categoria),
  );
  return boxes.reduce<Vec3 | null>((widest, box) => (widest === null || box[0] > widest[0] ? box : widest), null);
}

const NOMINAL_DESK = widestDefaultBox("mesa") ?? boxSizeOf("lamp");
const NOMINAL_FLOOR = widestDefaultBox("chao") ?? boxSizeOf("plant");
const NOMINAL_WALL = widestDefaultBox("parede") ?? boxSizeOf("poster");
/** O que o marcador reserva na prateleira: um encaixe. */
const NOMINAL_SHELF: Vec3 = [0.1, 0.1, 0.1];

/** Um extra da cena com a peça carregada: onde a pessoa pôs e o corpo dele. */
interface ExtraEntry {
  item: ItemOf<"extra">;
  categoria: ExtraCategoryId;
  superficie: SceneSurface;
  body: ItemBody;
}

/** Onde cada extra da cena ficou, ou por que não aparece. */
export interface ExtraOutcome {
  produtoId: string;
  superficie: SceneSurface;
  /** O encaixe (`mesa_esquerda_1`, `socket_item_2`, `chao_1`, `parede_2`…); `null` se não coube. */
  encaixe: string | null;
  /** Por que não coube; `null` se ficou. */
  blocker: ExtraBlocker | null;
}

/** Os extras da cena com a peça carregada, na ordem da cena. */
export function extraEntries(scene: Scene, lookup: ProductLookup, manifest: ModelManifest | null): ExtraEntry[] {
  return scene.itens.flatMap((item) => {
    if (item.slot !== "extra") return [];
    const product = lookup(item.produto_id);
    if (!product || !isExtraCategory(product.categoria)) return [];
    const categoria = product.categoria;
    const body = resolveBody(categoria, product.modelo_3d_id, withColor(product.params_3d, item.cor), manifest);
    return [{ item, categoria, superficie: extraSurfaceOf(categoria, item.superficie), body }];
  });
}

const keyOf = (entry: ExtraEntry) => `extra-${entry.item.produto_id}`;

/**
 * O 1º extra da mesa, no lugar de sempre (`firstDeskAnchor`): a montagem o
 * põe antes do gabinete, que não o cobre. `null` sem extra na mesa.
 */
export function leadingDeskExtra(
  entries: readonly ExtraEntry[],
  monitorLeft: number | null,
  anchors: DeskAnchors,
): AssembledItem | null {
  const entry = entries.find((candidate) => candidate.superficie === "mesa");
  if (!entry) return null;
  const anchor = firstDeskAnchor(sizeOf(entry.body)[0], monitorLeft, anchors);
  return placed(keyOf(entry), "extra", anchor, entry.body);
}

/**
 * No `socket_extra` se o extra (largura já escalada) couber à esquerda do(s)
 * monitor(es), com `DESK_EXTRA_GAP` de folga; senão na frente à esquerda (na
 * `desk_l`, os dois são o mesmo lugar, no braço, à frente dos monitores).
 */
function firstDeskAnchor(width: number, monitorLeft: number | null, { extras, extraFront }: DeskAnchors): SlotAnchor {
  const right = extras.desk.position[0] + width / 2;
  const fits = monitorLeft === null || right + DESK_EXTRA_GAP <= monitorLeft;
  return fits ? extras.desk : extraFront;
}

/** O que a mesa oferece aos extras: os tampos, o centro do posto e as fileiras. */
function deskSpace(desk: DeskModelId, anchors: DeskAnchors): DeskSpace {
  const layout = DESK_LAYOUTS[desk];
  const arm: TopRect[] = [];
  if (layout.arm) {
    const [minX, , minZ] = onDesk(layout, [layout.arm.minX, 0, layout.arm.minZ]);
    const [maxX, , maxZ] = onDesk(layout, [layout.arm.maxX, 0, layout.arm.maxZ]);
    arm.push({ minX, maxX, minZ, maxZ });
  }
  const back = anchors.monitor.position[2];
  const front = anchors.extraFront.position[2];
  return {
    tops: [anchors.top, ...arm],
    topY: anchors.topY,
    pivotX: anchors.monitor.position[0],
    rows: { direita: [back], esquerda: front === back ? [back] : [back, front] },
  };
}

export interface FirstExtras {
  /** Na mesa, o 1º e os outros, na ordem em que entraram. */
  desk: AssembledItem[];
  floor: AssembledItem[];
  /** O 1º pôster; os outros vêm depois da prateleira (`placeLateExtras`). */
  wall: AssembledItem[];
  outcomes: ExtraOutcome[];
  /** Quantos de cada lado da mesa. */
  deskSides: Readonly<Record<DeskSide, number>>;
}

/**
 * Mesa, chão e 1º pôster, com as peças fixas já postas (`fixed`: gabinete,
 * monitores, braço, periféricos, cadeira):
 *
 * - mesa: o 1º no lugar de sempre (`lead`); depois direita, esquerda,
 *   direita…, até três de cada lado, lado a lado na faixa de trás (à
 *   esquerda, também na fileira da frente), sem cruzar nada no tampo;
 * - chão: o 1º no lugar de sempre (à direita da mesa), o 2º do outro lado;
 * - parede: o 1º pôster no lugar de sempre.
 */
export function placeFirstExtras(
  entries: readonly ExtraEntry[],
  lead: AssembledItem | null,
  fixed: readonly AssembledItem[],
  desk: DeskModelId,
  anchors: DeskAnchors,
): FirstExtras {
  const result: FirstExtras = { desk: [], floor: [], wall: [], outcomes: [], deskSides: { esquerda: 0, direita: 0 } };
  const sides = { esquerda: 0, direita: 0 };
  const space = deskSpace(desk, anchors);
  const obstacles = fixed.filter((item) => item.slot !== "tapete").map(itemBox);
  const outcome = (entry: ExtraEntry, encaixe: string | null, blocker: ExtraBlocker | null) =>
    result.outcomes.push({ produtoId: entry.item.produto_id, superficie: entry.superficie, encaixe, blocker });

  for (const entry of entries) {
    if (entry.superficie === "mesa") {
      if (lead && result.desk.length === 0) {
        result.desk.push(lead);
        obstacles.push(itemBox(lead));
        sides.esquerda += 1;
        outcome(entry, "mesa_esquerda_1", null);
        continue;
      }
      const spot = nextDeskSpot(sizeOf(entry.body), sides, space, obstacles);
      if ("blocker" in spot) {
        outcome(entry, null, spot.blocker);
        continue;
      }
      const item = placed(keyOf(entry), "extra", { position: spot.position, rotationY: 0, surface: "desk" }, entry.body);
      result.desk.push(item);
      obstacles.push(itemBox(item));
      sides[spot.side] += 1;
      outcome(entry, `mesa_${spot.side}_${sides[spot.side]}`, null);
    } else if (entry.superficie === "chao") {
      const index = result.floor.length;
      const anchor =
        index === 0 ? anchors.extras.floor : index === 1 ? otherFloorAnchor(sizeOf(entry.body)[0], anchors) : "cheia";
      if (typeof anchor === "string") {
        outcome(entry, null, anchor);
        continue;
      }
      result.floor.push(placed(keyOf(entry), "extra", anchor, entry.body));
      outcome(entry, `chao_${index + 1}`, null);
    } else if (entry.superficie === "parede" && result.wall.length === 0) {
      const anchor = onWall(anchors.extras.wall.position, sizeOf(entry.body)[2]);
      result.wall.push(placed(keyOf(entry), "extra", anchor, entry.body));
      outcome(entry, "parede_1", null);
    }
  }
  result.deskSides = sides;
  return result;
}

/**
 * O lado com menos extras (no empate, a esquerda: o 1º já está nela, então
 * a ordem fica direita, esquerda, direita…); cheio ou sem lugar, o outro.
 */
function nextDeskSpot(
  size: Vec3,
  sides: Readonly<Record<DeskSide, number>>,
  space: DeskSpace,
  obstacles: readonly SubjectBox[],
): { position: Vec3; side: DeskSide } | { blocker: ExtraBlocker } {
  const preferred: DeskSide = sides.direita < sides.esquerda ? "direita" : "esquerda";
  const order: DeskSide[] = [preferred, preferred === "direita" ? "esquerda" : "direita"];
  const open = order.filter((side) => sides[side] < DESK_SIDE_CAPACITY);
  if (open.length === 0) return { blocker: "cheia" };
  for (const side of open) {
    const position = deskSpot(size, side, space, obstacles);
    if (position) return { position, side };
  }
  return { blocker: "sem_espaco" };
}

/**
 * O 2º extra do chão: do outro lado da mesa (à esquerda), no simétrico do 1º
 * em relação ao meio do tampo, puxado até ficar fora da mesa e longe da
 * parede da esquerda; `sem_espaco` se não cabe entre as duas.
 */
function otherFloorAnchor(width: number, anchors: DeskAnchors): SlotAnchor | ExtraBlocker {
  const [x, y, z] = anchors.extras.floor.position;
  const { top } = anchors;
  const min = ROOM.leftWallX + SIDE_WALL_GAP + width / 2;
  const max = top.minX - EXTRA_GAP - width / 2;
  if (min > max) return "sem_espaco";
  const mirrored = Math.min(max, Math.max(min, top.minX + top.maxX - x));
  return { position: [toNanometer(mirrored), y, z], rotationY: 0, surface: "floor" };
}

/** Na parede, afastado do plano dela metade da profundidade: a origem fica no meio dela. */
function onWall([x, y, z]: Vec3, depth: number): SlotAnchor {
  return { position: [x, y, z + depth / 2], rotationY: 0, surface: "wall" };
}

/** O que já está na parede e na prateleira quando entram os últimos extras. */
export interface LateSurroundings {
  /** A cena pediu a prateleira. */
  shelfAsked: boolean;
  /** Onde ela ficou; `null` se não coube (ou não foi pedida). */
  shelf: ShelfPlacement | null;
  panel: PanelPlacement | null;
  /** Os brilhos das fitas e do painel (os que ficam na parede de fundo contam). */
  glow: readonly GlowDecal[];
}

export interface LateExtras {
  wall: AssembledItem[];
  shelf: AssembledItem[];
  outcomes: ExtraOutcome[];
  /** Encaixes ocupados da prateleira. */
  shelfTaken: ReadonlySet<WallShelfSocket>;
}

/**
 * Prateleira e os outros pôsteres, depois de a prateleira achar o lugar dela
 * (que evita o 1º pôster): os objetos nos encaixes dela, os pôsteres na
 * mesma altura do 1º, ao lado dele, sem cruzar monitores, a prateleira e o
 * espaço dos objetos sobre ela, o painel, os brilhos na parede e os outros
 * pôsteres. Assim nenhum pôster fica atrás da prateleira.
 */
export function placeLateExtras(
  entries: readonly ExtraEntry[],
  items: readonly AssembledItem[],
  surroundings: LateSurroundings,
  anchors: DeskAnchors,
): LateExtras {
  const result: LateExtras = { wall: [], shelf: [], outcomes: [], shelfTaken: new Set() };
  const taken = new Set<WallShelfSocket>();
  const obstacles = wallObstacles(items, surroundings);
  // O 1º pôster já está em `items` (`placeFirstExtras`).
  let posters = 0;
  const outcome = (entry: ExtraEntry, encaixe: string | null, blocker: ExtraBlocker | null) =>
    result.outcomes.push({ produtoId: entry.item.produto_id, superficie: entry.superficie, encaixe, blocker });

  for (const entry of entries) {
    if (entry.superficie === "prateleira") {
      const spot = shelfEntrySpot(entry, surroundings, taken);
      if (typeof spot === "string") {
        outcome(entry, null, spot);
        continue;
      }
      spot.sockets.forEach((socket) => taken.add(socket));
      result.shelf.push(placed(keyOf(entry), "extra", { position: spot.position, rotationY: 0, surface: "desk" }, entry.body));
      outcome(entry, spot.sockets.join("+"), null);
    } else if (entry.superficie === "parede") {
      posters += 1;
      if (posters === 1) continue;
      if (posters > SURFACE_CAPACITY.parede) {
        outcome(entry, null, "cheia");
        continue;
      }
      const position = posterSpot(sizeOf(entry.body), obstacles, anchors);
      if (position === null) {
        posters -= 1;
        outcome(entry, null, "sem_espaco");
        continue;
      }
      const item = placed(keyOf(entry), "extra", onWall(position, sizeOf(entry.body)[2]), entry.body);
      result.wall.push(item);
      obstacles.push(wallRectOf(item));
      outcome(entry, `parede_${posters}`, null);
    }
  }
  result.shelfTaken = taken;
  return result;
}

function shelfEntrySpot(entry: ExtraEntry, { shelfAsked, shelf }: LateSurroundings, taken: ReadonlySet<WallShelfSocket>) {
  if (!shelfAsked) return "sem_prateleira";
  if (!shelf) return "prateleira_fora";
  const mount = extraRuleOf(entry.categoria).encaixe === "pendurado" ? "pendurado" : "topo";
  return shelfSpot(sizeOf(entry.body), mount, shelf, taken, ROOM.wallHeight);
}

/**
 * O pôster na altura do 1º (borda de baixo a 1,30 m), o mais perto dele,
 * primeiro à direita, sem passar da borda direita do tampo: o ponto no plano
 * da parede, ou `null`.
 */
function posterSpot([width, height]: Vec3, obstacles: readonly WallRect[], anchors: DeskAnchors): Vec3 | null {
  const [fromX, bottom, z] = anchors.extras.wall.position;
  const range = { min: ROOM.leftWallX + SIDE_WALL_GAP, max: anchors.top.maxX };
  const x = wallSpot(width, height, bottom, fromX, range, obstacles);
  return x === null ? null : [x, bottom, z];
}

/** O contorno da peça visto de frente (x e y). */
function wallRectOf(item: AssembledItem): WallRect {
  const { min, max } = itemBox(item);
  return { minX: min[0], maxX: max[0], minY: min[1], maxY: max[1] };
}

/**
 * Tudo que um pôster novo não pode cobrir: as peças (o tapete não), a
 * prateleira com o espaço dos objetos sobre ela, o painel e os brilhos na
 * parede de fundo.
 */
function wallObstacles(items: readonly AssembledItem[], { shelf, panel, glow }: LateSurroundings): WallRect[] {
  const rects = items.filter((item) => item.slot !== "tapete").map(wallRectOf);
  if (shelf) {
    const [x, y] = shelf.position;
    rects.push({
      minX: x - shelf.width / 2,
      maxX: x + shelf.width / 2,
      minY: y,
      maxY: y + WALL_SHELF_SIZE.thickness + SHELF_ITEM_MAX.height,
    });
  }
  if (panel) {
    const [x, y] = panel.position;
    rects.push({
      minX: x - HEX_PANEL_SIZE.width / 2,
      maxX: x + HEX_PANEL_SIZE.width / 2,
      minY: y - HEX_PANEL_SIZE.height / 2,
      maxY: y + HEX_PANEL_SIZE.height / 2,
    });
  }
  for (const decal of glow) {
    const [x, y, z] = decal.position;
    const flat = decal.rotation.every((angle) => Math.abs(angle) < 1e-9);
    if (flat && Math.abs(z - ROOM.backWallZ) < ON_BACK_WALL) {
      const [width, height] = decal.size;
      rects.push({ minX: x - width / 2, maxX: x + width / 2, minY: y - height / 2, maxY: y + height / 2 });
    }
  }
  return rects;
}

export interface NextExtra {
  /**
   * Onde entraria o próximo extra: primeiro nas superfícies ainda sem extra,
   * depois no próximo encaixe livre, na ordem mesa, prateleira, chão e
   * parede; sem lugar, o 1º pôster (como antes de haver vários por superfície).
   */
  anchor: SlotAnchor;
  /** Não cabe mais nenhum extra (o limite do editor ou nenhum encaixe livre). */
  full: boolean;
}

export interface ExtrasState {
  entries: readonly ExtraEntry[];
  first: FirstExtras;
  late: LateExtras;
  items: readonly AssembledItem[];
  surroundings: LateSurroundings;
  monitorLeft: number | null;
  desk: DeskModelId;
  anchors: DeskAnchors;
  extraCount: number;
}

/** O marcador "Adicionar extra": o próximo encaixe livre (veja `NextExtra`). */
export function nextExtra(state: ExtrasState): NextExtra {
  const { first, late, anchors, surroundings } = state;
  const fallback: NextExtra = { anchor: anchors.extras.wall, full: true };
  if (state.extraCount >= SLOTS.extra.maxItems) return fallback;
  const drawn: Record<SceneSurface, number> = {
    mesa: first.desk.length,
    prateleira: late.shelf.length,
    chao: first.floor.length,
    parede: first.wall.length + late.wall.length,
  };
  const surfaces = SCENE_SURFACES.filter((surface) => surface !== "prateleira" || surroundings.shelf !== null);
  const probes = new Map(surfaces.map((surface) => [surface, probe(surface, drawn[surface], state)] as const));
  const empty = surfaces.find((surface) => drawn[surface] === 0 && probes.get(surface));
  const next = empty ?? surfaces.find((surface) => probes.get(surface));
  const anchor = next === undefined ? undefined : probes.get(next);
  return anchor ? { anchor, full: false } : fallback;
}

/** Onde o próximo extra de tamanho comum entraria na superfície; `null` sem lugar. */
function probe(surface: SceneSurface, count: number, state: ExtrasState): SlotAnchor | null {
  const { anchors, first, late, surroundings } = state;
  if (count >= SURFACE_CAPACITY[surface]) return null;
  switch (surface) {
    case "mesa": {
      if (count === 0) return firstDeskAnchor(NOMINAL_DESK[0], state.monitorLeft, anchors);
      const obstacles = [...state.items.filter((item) => item.slot !== "tapete"), ...first.desk].map(itemBox);
      const spot = nextDeskSpot(NOMINAL_DESK, first.deskSides, deskSpace(state.desk, anchors), obstacles);
      return "position" in spot ? { position: spot.position, rotationY: 0, surface: ANCHOR_SURFACES.mesa } : null;
    }
    case "prateleira": {
      if (!surroundings.shelf) return null;
      const spot = shelfSpot(NOMINAL_SHELF, "topo", surroundings.shelf, late.shelfTaken, ROOM.wallHeight);
      return typeof spot === "string" ? null : { position: spot.position, rotationY: 0, surface: ANCHOR_SURFACES.prateleira };
    }
    case "chao": {
      if (count === 0) return anchors.extras.floor;
      const anchor = otherFloorAnchor(NOMINAL_FLOOR[0], anchors);
      return typeof anchor === "string" ? null : anchor;
    }
    case "parede": {
      if (count === 0) return anchors.extras.wall;
      const position = posterSpot(NOMINAL_WALL, wallObstacles([...state.items, ...late.wall], surroundings), anchors);
      return position ? { position, rotationY: 0, surface: ANCHOR_SURFACES.parede } : null;
    }
  }
}

/** As superfícies (mesa, chão, parede) com algum extra desenhado; a prateleira não entra. */
export function usedSurfaces(first: FirstExtras, late: LateExtras): ReadonlySet<AnchorSurface> {
  const used = new Set<AnchorSurface>();
  if (first.desk.length > 0) used.add("desk");
  if (first.floor.length > 0) used.add("floor");
  if (first.wall.length + late.wall.length > 0) used.add("wall");
  return used;
}
