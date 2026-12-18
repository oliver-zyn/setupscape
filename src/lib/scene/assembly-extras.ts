import { HEADSET_STAND_SOCKET } from "@/lib/models/accessory-models";
import type { ModelManifest } from "@/lib/models/manifest";
import { EXTRA_CATEGORY_IDS, type ExtraCategoryId } from "@/lib/pieces/categories";
import { EXTRA_TYPE_INFO } from "@/lib/pieces/options";
import { extraPiece } from "@/lib/pieces/resolve";
import {
  hangingPlantSpot,
  micArmSpot,
  micPartBoxes,
  monitorSetBoxes,
  monitorTopAnchor,
  speakerPairSpots,
  type AccessorySpace,
} from "./accessory-spots";
import { ROOM, type AnchorSurface, type DeskAnchors, type SlotAnchor, type Vec3 } from "./anchors";
import {
  boxSizeOf,
  localBoxOf,
  pieceBody,
  placed,
  sizeOf,
  type AssembledItem,
  type ItemBody,
  type ItemOf,
} from "./assembly-body";
import { DESK_LAYOUTS, onDesk, toNanometer, type DeskModelId, type TopRect } from "./desks";
import { EXTRA_PLACEMENTS, extraItems, extraRuleOf, extraSurfaceOf, type ExtraMount } from "./edit";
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
import { footprintEnters } from "./assembly-monitors";
import { footprint } from "./assembly-peripherals";
import { webcamShiftBesideBar } from "./light-bar";
import { itemBox, placedBox, type SubjectBox } from "./framing-subject";
import { backWallHook, leftWallHook, type HookExtent } from "./hook-spots";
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
/** O monitor 1 (`assembly-monitors.ts`): a webcam e a barra de luz vão no topo dele. */
export const MAIN_MONITOR_KEY = "monitor-0";
/** A chave do segundo monitor desenhado. */
export const SECOND_MONITOR_KEY = "monitor-1";
/** Folga até a parede da esquerda (a da janela), para a planta e os pôsteres. */
const SIDE_WALL_GAP = 0.05;
/** O decalque mais longe que isso da parede de fundo não está nela. */
const ON_BACK_WALL = 0.01;
/** Diferença que não conta como encostar ou sair do lugar (arredondamento de ponto flutuante). */
const EPSILON = 1e-9;
/**
 * Folga do 1º extra do chão para o que está no chão no lugar dele (o
 * gabinete ao lado da `desk_160_drawers`): a mesma que a planta tem do
 * gabinete sob as outras mesas (18 a 25 cm). Mais perto, ela tapa a lateral
 * de vidro no "Por dentro".
 */
export const FLOOR_NEIGHBOR_GAP = 0.2;

/** O ponto do marcador de cada superfície da cena (a prateleira é um tampo). */
const ANCHOR_SURFACES: Readonly<Record<SceneSurface, AnchorSurface>> = {
  mesa: "desk",
  prateleira: "desk",
  chao: "floor",
  parede: "wall",
};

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

/** Um extra da cena: onde a pessoa pôs e o corpo dele. */
interface ExtraEntry {
  item: ItemOf<"extra">;
  /** A posição do extra na lista de extras da cena (`extraItems`). */
  index: number;
  /** Estável entre montagens (`extraItemKey`): serve de `key` no React. */
  key: string;
  categoria: ExtraCategoryId;
  superficie: SceneSurface;
  body: ItemBody;
  /** O lugar próprio dele na superfície (a regra da categoria ou do modelo). */
  mount: ExtraMount;
  /** O headset pendurado no `socket_headset` deste suporte: ele sai da lista e vai junto. */
  carried?: ExtraEntry;
}

/** Onde cada extra da cena ficou, ou por que não aparece. */
export interface ExtraOutcome {
  /** A posição do extra na lista de extras da cena (`extraItems`). */
  index: number;
  superficie: SceneSurface;
  /** O encaixe (`mesa_esquerda_1`, `socket_item_2`, `chao_1`, `parede_2`…); `null` se não coube. */
  encaixe: string | null;
  /** Por que não coube; `null` se ficou. */
  blocker: ExtraBlocker | null;
}

/**
 * A chave do extra montado: pelo `id` dele (`extra-e3`), que não muda quando
 * outro sai; sem id (cenas de antes), pelo tipo e quantos dele vêm antes
 * (`extra-planta-1`).
 */
export function extraItemKey(item: ItemOf<"extra">, nth: number): string {
  return item.id !== undefined ? `extra-${item.id}` : `extra-${item.tipo.replaceAll("_", "-")}-${nth + 1}`;
}

/**
 * Os extras da cena, na ordem da cena; o headset que vai para um suporte
 * (`hangHeadsets`) fica dentro dele.
 */
export function extraEntries(scene: Scene, manifest: ModelManifest | null): ExtraEntry[] {
  const seen = new Map<string, number>();
  const entries = extraItems(scene).map((item, index): ExtraEntry => {
    const piece = extraPiece(item);
    const categoria = EXTRA_TYPE_INFO[item.tipo].categoria;
    const nth = seen.get(item.tipo) ?? 0;
    seen.set(item.tipo, nth + 1);
    return {
      item,
      index,
      key: extraItemKey(item, nth),
      categoria,
      superficie: extraSurfaceOf(categoria, item.superficie, piece.modelId),
      body: pieceBody(piece, manifest),
      mount: extraRuleOf(categoria, piece.modelId).encaixe,
    };
  });
  return hangHeadsets(entries);
}

/**
 * O 1º headset de cada superfície vai para o `socket_headset` do 1º suporte
 * dela (sem giro próprio), em vez de ocupar um encaixe: o suporte o leva
 * (`carried`, preso no modelo) e ele sai da lista. Só com o modelo do
 * suporte: a caixa genérica não tem o encaixe, e o headset fica no dele.
 */
function hangHeadsets(entries: readonly ExtraEntry[]): ExtraEntry[] {
  const hung = new Set<ExtraEntry>();
  const served = new Set<SceneSurface>();
  const withStands = entries.map((entry) => {
    const { body } = entry;
    if (entry.categoria !== "headset_stand" || served.has(entry.superficie)) return entry;
    served.add(entry.superficie);
    const headset = entries.find((other) => other.categoria === "headset" && other.superficie === entry.superficie);
    if (!headset || body.kind !== "model" || !body.model.sockets.includes(HEADSET_STAND_SOCKET.name)) return entry;
    hung.add(headset);
    const attachment = { key: keyOf(headset), socket: HEADSET_STAND_SOCKET.name, rotationY: 0, body: headset.body };
    return { ...entry, carried: headset, body: { ...body, attachments: [...body.attachments, attachment] } };
  });
  return withStands.filter((entry) => !hung.has(entry));
}

const keyOf = (entry: ExtraEntry) => entry.key;

/**
 * Anota onde o extra ficou (ou por que não aparece); o headset que ele leva
 * vai junto, no `socket_headset` dele (ou com o mesmo motivo).
 */
function recordOutcome(
  outcomes: ExtraOutcome[],
  entry: ExtraEntry,
  encaixe: string | null,
  blocker: ExtraBlocker | null,
): void {
  for (const shown of entry.carried ? [entry, entry.carried] : [entry]) {
    const hung = shown !== entry && encaixe !== null;
    outcomes.push({
      index: shown.index,
      superficie: shown.superficie,
      encaixe: hung ? HEADSET_STAND_SOCKET.name : encaixe,
      blocker,
    });
  }
}

/** A planta pendente, num encaixe de cima da prateleira (`pendente`). */
function isHangingPlant(entry: ExtraEntry): boolean {
  return entry.superficie === "prateleira" && entry.mount === "pendente";
}

/**
 * A cena pede uma planta pendente na prateleira: a montagem tenta a
 * prateleira mais alta, para os ramos caírem livres.
 */
export function asksHangingPlant(entries: readonly ExtraEntry[]): boolean {
  return entries.some(isHangingPlant);
}

/** Alguma planta pendente aparece na prateleira (`placeLateExtras`). */
export function showsHangingPlant(entries: readonly ExtraEntry[], late: LateExtras): boolean {
  const shown = new Set(late.outcomes.filter((outcome) => outcome.blocker === null).map((outcome) => outcome.index));
  return entries.some((entry) => isHangingPlant(entry) && shown.has(entry.index));
}

/** A caixa do extra em volta da origem, com o headset que ele segura. */
function entryLocalBox(entry: ExtraEntry): { center: Vec3; size: Vec3 } {
  const own = localBoxOf(entry.body);
  if (!entry.carried) return own;
  const hung = localBoxOf(entry.carried.body);
  const socket = HEADSET_STAND_SOCKET.position;
  const axes = [0, 1, 2] as const;
  const min = axes.map((axis) =>
    Math.min(own.center[axis] - own.size[axis] / 2, socket[axis] + hung.center[axis] - hung.size[axis] / 2),
  );
  const max = axes.map((axis) =>
    Math.max(own.center[axis] + own.size[axis] / 2, socket[axis] + hung.center[axis] + hung.size[axis] / 2),
  );
  return {
    center: [((min[0] ?? 0) + (max[0] ?? 0)) / 2, ((min[1] ?? 0) + (max[1] ?? 0)) / 2, ((min[2] ?? 0) + (max[2] ?? 0)) / 2],
    size: [(max[0] ?? 0) - (min[0] ?? 0), (max[1] ?? 0) - (min[1] ?? 0), (max[2] ?? 0) - (min[2] ?? 0)],
  };
}

/**
 * Largura, altura e fundo que o extra ocupa no encaixe, em volta da origem:
 * as medidas dele; com um headset pendurado, as do conjunto.
 */
function packSize(entry: ExtraEntry): Vec3 {
  if (!entry.carried) return sizeOf(entry.body);
  const { center, size } = entryLocalBox(entry);
  const half = (axis: 0 | 2) => Math.abs(center[axis]) + size[axis] / 2;
  return [2 * half(0), center[1] + size[1] / 2, 2 * half(2)];
}

/** O que o extra posto ocupa para os próximos: o microfone, pelas partes; o suporte, com o headset. */
function placedBoxes(item: AssembledItem, entry: ExtraEntry): SubjectBox[] {
  if (entry.mount === "borda") return micPartBoxes(item);
  return [entry.carried ? placedBox(item, entryLocalBox(entry)) : itemBox(item)];
}

/** O 1º extra de cima da mesa (`topo`), onde ele fica e de que lado do posto. */
export interface LeadExtra {
  item: AssembledItem;
  entry: ExtraEntry;
  side: DeskSide;
}

/**
 * Onde o 1º extra de cima da mesa procura o lugar de sempre: o lado do tampo
 * (`side`) e onde acaba o espaço desse lado (`edge`): a borda do conjunto de
 * monitores ou, com as caixas de som, a da caixa desse lado; `null` sem
 * monitor.
 */
export interface LeadRoom {
  side: DeskSide;
  edge: number | null;
}

/**
 * O lado oposto ao segundo monitor: à esquerda, como sempre; à direita só com
 * o segundo desenhado à esquerda (`secondLeft`) e o simétrico do lugar de
 * sempre no tampo principal (na `desk_l`, ele fica no braço da mesa, que só
 * existe à esquerda). `span`: as bordas do conjunto; `null` sem monitor.
 */
export function leadRoom(
  span: { left: number; right: number } | null,
  secondLeft: boolean,
  anchors: DeskAnchors,
): LeadRoom {
  const { extras, extraFront, top } = anchors;
  const mirrors = secondLeft && [extras.desk, extraFront].every((anchor) => onTop(mirrored(anchor, top), top));
  const side: DeskSide = mirrors ? "direita" : "esquerda";
  return { side, edge: span === null ? null : side === "esquerda" ? span.left : span.right };
}

/** O espaço do 1º extra até fora da caixa de som do lado dele (`pair`: as bordas de fora do par). */
export function beyondSpeaker({ side, edge }: LeadRoom, pair: { left: number; right: number }): LeadRoom {
  if (side === "esquerda") return { side, edge: Math.min(pair.left, edge ?? pair.left) };
  return { side, edge: Math.max(pair.right, edge ?? pair.right) };
}

/**
 * O 1º extra de cima da mesa, no lugar de sempre (`firstDeskAnchor`) do lado
 * do `room`: a montagem o põe antes do gabinete, que não o cobre.
 * `monitors`: os monitores desenhados. `null` sem extra de cima na mesa, ou
 * sem o lugar de sempre livre: ele entra depois, como os outros.
 */
export function leadingDeskExtra(
  entries: readonly ExtraEntry[],
  room: LeadRoom,
  monitors: readonly AssembledItem[],
  anchors: DeskAnchors,
): LeadExtra | null {
  const entry = entries.find((candidate) => candidate.superficie === "mesa" && candidate.mount === "topo");
  if (!entry) return null;
  const anchor = firstDeskAnchor(packSize(entry), room, monitors, anchors);
  return anchor ? { item: placed(keyOf(entry), "extra", anchor, entry.body), entry, side: room.side } : null;
}

/** O contorno do 1º extra no tampo (com o headset pendurado, o do conjunto): o gabinete não o cobre. */
export function leadArea({ item, entry }: LeadExtra): TopRect {
  if (!entry.carried) return footprint(item);
  const { min, max } = placedBox(item, entryLocalBox(entry));
  return { minX: min[0], maxX: max[0], minZ: min[2], maxZ: max[2] };
}

/**
 * As bordas de fora das caixas de som, se o 1º par da mesa cabe ao lado dos
 * monitores (`monitorSet`) sem cruzar o que já está no tampo (`fixed`: o
 * gabinete como a cena o poria). `null` sem par ou sem lugar para ele.
 */
export function speakerPairEdges(
  entries: readonly ExtraEntry[],
  monitorSet: readonly AssembledItem[],
  fixed: readonly AssembledItem[],
  desk: DeskModelId,
  anchors: DeskAnchors,
): { left: number; right: number } | null {
  const entry = entries.find((candidate) => candidate.superficie === "mesa" && candidate.mount === "par");
  if (!entry) return null;
  const set = monitorSetBoxes(monitorSet, anchors.monitor);
  const obstacles = [...monitorSet, ...fixed].filter((item) => item.slot !== "tapete").map(itemBox);
  const pair = speakerPairSpots(entry.body, set, accessorySpace(desk, anchors), obstacles);
  if (!pair) return null;
  const half = sizeOf(entry.body)[0] / 2;
  return { left: pair.left[0] - half, right: pair.right[0] + half };
}

/**
 * À esquerda, no `socket_extra` se o extra (medidas já escaladas) couber antes
 * da borda do `room`, com `DESK_EXTRA_GAP` de folga; senão na frente à
 * esquerda (na `desk_l`, os dois são o mesmo lugar, no braço, à frente dos
 * monitores), se ali o segundo monitor (entre os `monitors`) não entra no
 * contorno dele: à esquerda, girado para a cadeira, o segundo traz a borda de
 * fora para a frente. À direita, o mesmo nos simétricos dos dois em relação
 * ao meio do tampo principal (como o gabinete). `null` se nenhum dos dois
 * serve.
 */
function firstDeskAnchor(
  size: Vec3,
  { side, edge }: LeadRoom,
  monitors: readonly AssembledItem[],
  { extras, extraFront, top }: DeskAnchors,
): SlotAnchor | null {
  const [back, front] =
    side === "esquerda" ? [extras.desk, extraFront] : [mirrored(extras.desk, top), mirrored(extraFront, top)];
  const [width, , depth] = size;
  const backX = back.position[0];
  const clear =
    edge === null ||
    (side === "esquerda" ? backX + width / 2 + DESK_EXTRA_GAP <= edge : edge + DESK_EXTRA_GAP <= backX - width / 2);
  if (clear) return back;
  const [x, , z] = front.position;
  const spot: TopRect = { minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 };
  const second = monitors.find((item) => item.key === SECOND_MONITOR_KEY);
  return second && footprintEnters(second, spot) ? null : front;
}

/** O simétrico do encaixe em relação ao meio do tampo principal. */
function mirrored(anchor: SlotAnchor, top: TopRect): SlotAnchor {
  const [x, y, z] = anchor.position;
  return { ...anchor, position: [toNanometer(top.minX + top.maxX - x), y, z] };
}

/** A origem do encaixe fica no tampo principal. */
function onTop({ position: [x, , z] }: SlotAnchor, top: TopRect): boolean {
  return x >= top.minX && x <= top.maxX && z >= top.minZ && z <= top.maxZ;
}

/** O que a mesa oferece aos acessórios: os tampos, o centro do posto e a fileira dos monitores. */
function accessorySpace(desk: DeskModelId, anchors: DeskAnchors): AccessorySpace {
  const { tops, topY, pivotX } = deskSpace(desk, anchors);
  return { tops, top: anchors.top, topY, pivotX, rowZ: anchors.monitor.position[2] };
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
  /** Na mesa: as caixas de som, o microfone, o 1º de cima e os outros, na ordem em que entraram. */
  desk: AssembledItem[];
  /** Presos na borda do tampo (o microfone): o tapete não os levanta. */
  clamped: string[];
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
 * - mesa: primeiro os lugares próprios (`placeDeskMounts`: as caixas de som
 *   e o microfone, depois do 1º de cima, que já foi posto); depois o 1º de
 *   cima no lugar de sempre (`lead`) e os outros alternando os lados, a
 *   começar pelo outro, até três de cada lado, lado a lado na faixa de trás
 *   (à esquerda, também na fileira da frente), sem cruzar nada no tampo. A
 *   webcam vai no monitor depois (`placeMonitorExtras`);
 * - chão: o 1º no lugar de sempre (à direita da mesa; com o gabinete no chão
 *   ao lado da mesa, depois dele: `firstFloorAnchor`), o 2º do outro lado;
 * - parede: o 1º pôster no lugar de sempre (o que pende de um prego vem
 *   depois, em `placeLateExtras`).
 */
export function placeFirstExtras(
  entries: readonly ExtraEntry[],
  lead: LeadExtra | null,
  fixed: readonly AssembledItem[],
  desk: DeskModelId,
  anchors: DeskAnchors,
): FirstExtras {
  const result: FirstExtras = {
    desk: [],
    clamped: [],
    floor: [],
    wall: [],
    outcomes: [],
    deskSides: { esquerda: 0, direita: 0 },
  };
  const sides = { esquerda: 0, direita: 0 };
  const space = deskSpace(desk, anchors);
  const obstacles = fixed.filter((item) => item.slot !== "tapete").map(itemBox);
  const outcome = (entry: ExtraEntry, encaixe: string | null, blocker: ExtraBlocker | null) =>
    recordOutcome(result.outcomes, entry, encaixe, blocker);
  if (lead) obstacles.push(...placedBoxes(lead.item, lead.entry));
  placeDeskMounts(entries, fixed, desk, anchors, obstacles, result);

  for (const entry of entries) {
    if (entry.superficie === "mesa") {
      if (entry.mount !== "topo") continue;
      if (lead?.entry === entry) {
        result.desk.push(lead.item);
        sides[lead.side] += 1;
        outcome(entry, `mesa_${lead.side}_1`, null);
        continue;
      }
      const spot = nextDeskSpot(packSize(entry), sides, space, obstacles);
      if ("blocker" in spot) {
        outcome(entry, null, spot.blocker);
        continue;
      }
      const item = placed(keyOf(entry), "extra", { position: spot.position, rotationY: 0, surface: "desk" }, entry.body);
      result.desk.push(item);
      obstacles.push(...placedBoxes(item, entry));
      sides[spot.side] += 1;
      outcome(entry, `mesa_${spot.side}_${sides[spot.side]}`, null);
    } else if (entry.superficie === "chao") {
      const index = result.floor.length;
      const anchor =
        index === 0
          ? firstFloorAnchor(sizeOf(entry.body), anchors, obstacles)
          : index === 1
            ? otherFloorAnchor(sizeOf(entry.body)[0], anchors)
            : "cheia";
      if (typeof anchor === "string") {
        outcome(entry, null, anchor);
        continue;
      }
      result.floor.push(placed(keyOf(entry), "extra", anchor, entry.body));
      outcome(entry, `chao_${index + 1}`, null);
    } else if (entry.superficie === "parede" && entry.mount === "parede" && result.wall.length === 0) {
      const anchor = onWall(anchors.extras.wall.position, sizeOf(entry.body)[2]);
      result.wall.push(placed(keyOf(entry), "extra", anchor, entry.body));
      outcome(entry, "parede_1", null);
    }
  }
  result.deskSides = sides;
  return result;
}

/**
 * Os lugares próprios da mesa, antes dos extras de cima (que se arrumam
 * para fora deles): o 1º par de caixas de som, uma de cada lado do conjunto
 * de monitores (`lados` se um lado não tem lugar), e o 1º microfone, na
 * borda de trás ao lado dele (`borda` sem lugar). Os outros pares e
 * microfones ficam guardados (`repetido`). Cada peça posta entra em
 * `obstacles`.
 */
function placeDeskMounts(
  entries: readonly ExtraEntry[],
  fixed: readonly AssembledItem[],
  desk: DeskModelId,
  anchors: DeskAnchors,
  obstacles: SubjectBox[],
  result: FirstExtras,
) {
  const outcome = (entry: ExtraEntry, encaixe: string | null, blocker: ExtraBlocker | null) =>
    recordOutcome(result.outcomes, entry, encaixe, blocker);
  const space = accessorySpace(desk, anchors);
  const monitors = fixed.filter((item) => item.slot === "monitor");
  const set = monitorSetBoxes(monitors, anchors.monitor);
  const onDesk = (mount: ExtraMount) => entries.filter((entry) => entry.superficie === "mesa" && entry.mount === mount);
  onDesk("par").forEach((entry, index) => {
    const pair = index === 0 ? speakerPairSpots(entry.body, set, space, obstacles) : null;
    if (!pair) {
      outcome(entry, null, index === 0 ? "lados" : "repetido");
      return;
    }
    const left = placed(keyOf(entry), "extra", { position: pair.left, rotationY: 0, surface: "desk" }, entry.body);
    const right = placed(
      `${keyOf(entry)}-direita`,
      "extra",
      { position: pair.right, rotationY: 0, surface: "desk" },
      entry.body,
      { mirrorX: true },
    );
    result.desk.push(left, right);
    obstacles.push(itemBox(left), itemBox(right));
    outcome(entry, "mesa_par", null);
  });
  onDesk("borda").forEach((entry, index) => {
    // Sem monitor, o lugar dele (`monitorSetBoxes`) também fica livre do braço.
    const spot = index === 0 ? micArmSpot(space, monitors.length > 0 ? obstacles : [...obstacles, ...set]) : null;
    if (!spot) {
      outcome(entry, null, index === 0 ? "borda" : "repetido");
      return;
    }
    const item = placed(keyOf(entry), "extra", { ...spot, surface: "desk" }, entry.body);
    result.desk.push(item);
    result.clamped.push(item.key);
    obstacles.push(...placedBoxes(item, entry));
    outcome(entry, spot.rotationY > 0 ? "borda_esquerda" : "borda_direita", null);
  });
}

/** O que a montagem põe no topo do monitor 1 depois do tapete: a webcam. */
export interface MonitorExtras {
  items: AssembledItem[];
  outcomes: ExtraOutcome[];
}

/**
 * A 1ª webcam da mesa no topo do monitor 1 (`monitorTopAnchor`), já com o
 * monitor na altura final (`items`, depois do tapete); as outras ficam
 * guardadas (`repetido`). Sem monitor, `sem_monitor`. Com a barra de luz
 * pedida (`lightBar`), a barra fica com o centro do topo: a webcam vai para
 * o lado dela num monitor largo (`webcamShiftBesideBar`) e, num estreito,
 * fica guardada (`barra_luz`).
 */
export function placeMonitorExtras(
  entries: readonly ExtraEntry[],
  items: readonly AssembledItem[],
  lightBar = false,
): MonitorExtras {
  const monitor = items.find((item) => item.key === MAIN_MONITOR_KEY);
  const shift = monitor && lightBar ? webcamShiftBesideBar(monitor) : 0;
  const result: MonitorExtras = { items: [], outcomes: [] };
  for (const entry of entries) {
    if (entry.superficie !== "mesa" || entry.mount !== "monitor") continue;
    const blocker: ExtraBlocker | null = !monitor
      ? "sem_monitor"
      : result.items.length > 0
        ? "repetido"
        : shift === null
          ? "barra_luz"
          : null;
    if (monitor && blocker === null && shift !== null) {
      result.items.push(placed(keyOf(entry), "extra", monitorTopAnchor(monitor, shift), entry.body));
    }
    result.outcomes.push({
      index: entry.index,
      superficie: entry.superficie,
      encaixe: blocker === null ? "monitor_1" : null,
      blocker,
    });
  }
  return result;
}

/**
 * O lado com menos extras (no empate, a esquerda: com o 1º nela, a ordem
 * fica direita, esquerda, direita…); cheio ou sem lugar, o outro.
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
 * O 1º extra do chão: no lugar de sempre, à direita da mesa. O que já está
 * no chão ali (das `obstacles`, só as que saem do chão: o gabinete ao lado
 * da `desk_160_drawers`, de qualquer tamanho) o leva para depois dele, à
 * direita, a `FLOOR_NEIGHBOR_GAP`: ele só anda para a direita, e só quando
 * o lugar de sempre está tomado. Nas outras mesas, nada do chão chega ali
 * (o gabinete fica sob o tampo), e ele fica no lugar de sempre; o que está
 * em cima da mesa nunca o move.
 */
function firstFloorAnchor([width, , depth]: Vec3, anchors: DeskAnchors, obstacles: readonly SubjectBox[]): SlotAnchor {
  const anchor = anchors.extras.floor;
  const [x, y, z] = anchor.position;
  const inTheWay = obstacles
    .filter(
      (box) =>
        box.min[1] < y + EPSILON &&
        box.min[2] < z + depth / 2 + EXTRA_GAP - EPSILON &&
        box.max[2] > z - depth / 2 - EXTRA_GAP + EPSILON,
    )
    .sort((a, b) => a.min[0] - b.min[0]);
  let left = x - width / 2;
  for (const box of inTheWay) {
    // Tomado é cruzar com a folga dos extras (como sempre); saindo, ele vai para longe dele.
    if (box.min[0] < left + width + EXTRA_GAP - EPSILON && box.max[0] + EXTRA_GAP > left + EPSILON) {
      left = box.max[0] + FLOOR_NEIGHBOR_GAP;
    }
  }
  const moved = left + width / 2;
  return moved - x > EPSILON ? { ...anchor, position: [toNanometer(moved), y, z] } : anchor;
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
 * pôsteres. Assim nenhum pôster fica atrás da prateleira. O que pende de um
 * prego (o apanhador de sonhos) entra na mesma conta da parede, na altura
 * própria, e vai para a parede da esquerda se a de fundo não tem lugar.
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
  const nearLeftWall = items.map(itemBox);
  // O 1º pôster já está em `items` (`placeFirstExtras`): conta na parede, mas não entra de novo.
  let firstPosterSkipped = false;
  let wallCount = entries.some(isPoster) ? 1 : 0;
  const hangObstacles = hangingObstacles(items, surroundings);
  const outcome = (entry: ExtraEntry, encaixe: string | null, blocker: ExtraBlocker | null) =>
    recordOutcome(result.outcomes, entry, encaixe, blocker);

  for (const entry of entries) {
    if (entry.superficie === "prateleira") {
      const spot =
        entry.mount === "pendente"
          ? hangingEntrySpot(entry, surroundings, taken, hangObstacles)
          : shelfEntrySpot(entry, surroundings, taken);
      if (typeof spot === "string") {
        outcome(entry, null, spot);
        continue;
      }
      spot.sockets.forEach((socket) => taken.add(socket));
      result.shelf.push(
        placed(keyOf(entry), "extra", { position: spot.position, rotationY: 0, surface: "desk" }, entry.body, {
          mirrorX: spot.mirrorX,
        }),
      );
      outcome(entry, spot.sockets.join("+"), null);
    } else if (entry.superficie === "parede") {
      if (isPoster(entry) && !firstPosterSkipped) {
        firstPosterSkipped = true;
        continue;
      }
      if (wallCount >= SURFACE_CAPACITY.parede) {
        outcome(entry, null, "cheia");
        continue;
      }
      const anchor = entry.mount === "prego" ? hookAnchor(entry, obstacles, nearLeftWall, anchors) : posterAnchor(entry, obstacles, anchors);
      if (anchor === null) {
        outcome(entry, null, "sem_espaco");
        continue;
      }
      const item = placed(keyOf(entry), "extra", anchor, entry.body);
      result.wall.push(item);
      if (item.rotationY === 0) obstacles.push(wallRectOf(item));
      nearLeftWall.push(itemBox(item));
      wallCount += 1;
      outcome(entry, `parede_${wallCount}`, null);
    }
  }
  result.shelfTaken = taken;
  return result;
}

/** O pôster (encaixe `parede`), não o que pende de um prego. */
function isPoster(entry: ExtraEntry): boolean {
  return entry.superficie === "parede" && entry.mount === "parede";
}

/** O pôster depois do 1º, na altura dele (`posterSpot`); `null` sem lugar. */
function posterAnchor(entry: ExtraEntry, obstacles: readonly WallRect[], anchors: DeskAnchors): SlotAnchor | null {
  const position = posterSpot(sizeOf(entry.body), obstacles, anchors);
  return position === null ? null : onWall(position, sizeOf(entry.body)[2]);
}

/**
 * O que pende de um prego: na parede de fundo, perto da direita do tampo,
 * sem cobrir nada; senão na parede da esquerda, longe da janela. `null` sem
 * lugar nas duas.
 */
function hookAnchor(
  entry: ExtraEntry,
  obstacles: readonly WallRect[],
  nearLeftWall: readonly SubjectBox[],
  anchors: DeskAnchors,
): SlotAnchor | null {
  const { center, size } = localBoxOf(entry.body);
  const extent: HookExtent = { width: size[0], bottom: center[1] - size[1] / 2, top: center[1] + size[1] / 2 };
  return backWallHook(extent, obstacles, anchors.top) ?? leftWallHook(extent, nearLeftWall);
}

/** Onde o extra fica na prateleira: a origem, os encaixes e se vai espelhado; ou por que não cabe. */
type ShelfEntrySpot = { position: Vec3; sockets: readonly WallShelfSocket[]; mirrorX: boolean } | ExtraBlocker;

function shelfEntrySpot(
  entry: ExtraEntry,
  { shelfAsked, shelf }: LateSurroundings,
  taken: ReadonlySet<WallShelfSocket>,
): ShelfEntrySpot {
  if (!shelfAsked) return "sem_prateleira";
  if (!shelf) return "prateleira_fora";
  const mount = entry.mount === "pendurado" ? "pendurado" : "topo";
  const spot = shelfSpot(packSize(entry), mount, shelf, taken, ROOM.wallHeight);
  return typeof spot === "string" ? spot : { ...spot, mirrorX: false };
}

/** A planta pendente num encaixe de cima, com os ramos livres (`hangingPlantSpot`). */
function hangingEntrySpot(
  entry: ExtraEntry,
  { shelfAsked, shelf }: LateSurroundings,
  taken: ReadonlySet<WallShelfSocket>,
  obstacles: readonly SubjectBox[],
): ShelfEntrySpot {
  if (!shelfAsked) return "sem_prateleira";
  if (!shelf) return "prateleira_fora";
  const spot = hangingPlantSpot(sizeOf(entry.body)[0], shelf, taken, obstacles);
  return typeof spot === "string" ? spot : { position: spot.position, sockets: [spot.socket], mirrorX: spot.mirrorX };
}

/** O que os ramos da planta pendente não podem cobrir: as peças (o tapete não) e o painel hexagonal. */
function hangingObstacles(items: readonly AssembledItem[], { panel }: LateSurroundings): SubjectBox[] {
  const boxes = items.filter((item) => item.slot !== "tapete").map(itemBox);
  if (panel) {
    const [x, y, z] = panel.position;
    const { width, height, depth } = HEX_PANEL_SIZE;
    boxes.push({ min: [x - width / 2, y - height / 2, z], max: [x + width / 2, y + height / 2, z + depth] });
  }
  return boxes;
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
  /** Onde o 1º extra de cima da mesa procura lugar, sem contar as caixas de som. */
  leadRoom: LeadRoom;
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
    // Só os de cima contam: caixas de som, microfone e webcam têm lugar próprio.
    mesa: first.deskSides.esquerda + first.deskSides.direita,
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
      const lead = count === 0 ? firstDeskAnchor(NOMINAL_DESK, state.leadRoom, state.items, anchors) : null;
      if (lead) return lead;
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
      if (count === 0) {
        const standing = state.items.filter((item) => item.slot !== "tapete").map(itemBox);
        return firstFloorAnchor(NOMINAL_FLOOR, anchors, standing);
      }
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
