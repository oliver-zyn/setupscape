import {
  DEFAULT_DESK_MODEL,
  DESK_LAYOUTS,
  DESK_MODEL_IDS,
  DESK_TOP_Y,
  deskSocket,
  mainTopRect,
  onDesk,
  type DeskLayout,
  type DeskModelId,
  type TopRect,
} from "./desks";
import { SLOT_GROUPS, type SlotId } from "./slots";

/** Ponto no sistema do site: Y para cima, frente para +Z, em metros. */
export type Vec3 = readonly [x: number, y: number, z: number];

/** Onde o item se apoia: orienta o marcador e o encaixe do item. */
export type AnchorSurface = "desk" | "floor" | "wall";

export interface SlotAnchor {
  /**
   * Onde fica a origem do item (centro da base). Em `wall`, o ponto está no
   * plano da parede: quem monta a cena afasta o item metade da profundidade.
   */
  position: Vec3;
  /** Giro em torno de Y, em radianos (0 = frente para +Z). */
  rotationY: number;
  surface: AnchorSurface;
}

/** Uma ou mais posições por slot (nos extras, uma por superfície). */
type SlotAnchorList = readonly [SlotAnchor, ...SlotAnchor[]];

/** Mesa de referência `desk_120`, com a origem no centro da base, no chão. */
export const DESK = {
  width: DESK_LAYOUTS[DEFAULT_DESK_MODEL].top.width,
  depth: DESK_LAYOUTS[DEFAULT_DESK_MODEL].top.depth,
  topHeight: DESK_TOP_Y,
} as const;

/** Folga entre o fundo do tampo e a parede de fundo (igual em todas as mesas). */
export const WALL_GAP = 0.02;

/**
 * Quarto em canto: chão, parede de fundo atrás da mesa e parede à esquerda,
 * abertas para a frente e para a direita, de onde a câmera olha.
 */
export const ROOM = {
  /** Plano da parede de fundo, com a face para +Z. */
  backWallZ: -DESK.depth / 2 - WALL_GAP,
  /** Plano da parede da esquerda, com a face para +X. */
  leftWallX: -1.2,
  /** Do plano da parede da esquerda para +X. */
  width: 4,
  /** Do plano da parede de fundo para +Z. */
  depth: 4,
  wallHeight: 2.8,
} as const;

/** Ordem em que o marcador dos extras visita as superfícies livres. */
export const EXTRA_SURFACE_ORDER = ["desk", "floor", "wall"] as const satisfies readonly AnchorSurface[];

/** Pôster com a borda de baixo a 1,30 m, no plano da parede de fundo, em todas as mesas. */
const WALL_EXTRA: SlotAnchor = { position: [-0.5, 1.3, ROOM.backWallZ], rotationY: 0, surface: "wall" };

/** Onde fica cada peça numa mesa do contrato, no sistema do site. */
export interface DeskAnchors {
  /** Tampo principal: o que fica sobre a mesa não passa da borda dele. */
  top: TopRect;
  /** Altura do tampo. */
  topY: number;
  /** `socket_monitor`: um monitor, ou o centro de dois lado a lado. */
  monitor: SlotAnchor;
  /** `socket_keyboard`. */
  keyboard: SlotAnchor;
  /** `socket_mouse`, com o teclado completo; mais perto de um teclado menor. */
  mouse: SlotAnchor;
  /** `socket_deskmat`: o desk mat; o mousepad vai para baixo do mouse. */
  deskmat: SlotAnchor;
  /** `socket_pc`, quando o gabinete cabe à direita do(s) monitor(es). */
  pc: SlotAnchor;
  /**
   * Gabinete que não cabe na mesa: no chão, embaixo do lado direito, no
   * espaço livre do contrato. A GPU vai junto, no mesmo encaixe do gabinete.
   */
  pcFloor: SlotAnchor;
  /** `socket_chair`, de frente para a mesa. */
  cadeira: SlotAnchor;
  /**
   * Encaixe dos extras por superfície (`EXTRA_SURFACES` de `edit.ts`): o
   * `socket_extra`, o chão à direita da mesa (a planta: à esquerda, a
   * cadeira a esconderia na vista 3/4) e a parede de fundo (o pôster).
   */
  extras: Readonly<Record<AnchorSurface, SlotAnchor>>;
  /** Extra da mesa que não cabe à esquerda do(s) monitor(es). */
  extraFront: SlotAnchor;
}

/** Encaixe sobre o tampo, sem giro. */
function onTop(position: Vec3): SlotAnchor {
  return { position, rotationY: 0, surface: "desk" };
}

function anchorsOf(desk: DeskLayout): DeskAnchors {
  return {
    top: mainTopRect(desk),
    topY: desk.origin[1] + DESK_TOP_Y,
    monitor: onTop(deskSocket(desk, "monitor")),
    keyboard: onTop(deskSocket(desk, "keyboard")),
    mouse: onTop(deskSocket(desk, "mouse")),
    deskmat: onTop(deskSocket(desk, "deskmat")),
    pc: onTop(deskSocket(desk, "pc")),
    pcFloor: { position: onDesk(desk, desk.pcFloor), rotationY: 0, surface: "floor" },
    cadeira: { position: deskSocket(desk, "chair"), rotationY: Math.PI, surface: "floor" },
    extras: {
      desk: onTop(deskSocket(desk, "extra")),
      floor: { position: desk.extraFloor, rotationY: 0, surface: "floor" },
      wall: WALL_EXTRA,
    },
    extraFront: onTop(onDesk(desk, desk.extraFront)),
  };
}

/** Os encaixes de cada mesa, calculados uma vez: a mesma mesa dá os mesmos objetos. */
export const DESK_ANCHORS: Readonly<Record<DeskModelId, DeskAnchors>> = Object.fromEntries(
  DESK_MODEL_IDS.map((id) => [id, anchorsOf(DESK_LAYOUTS[id])]),
) as Record<DeskModelId, DeskAnchors>;

const DEFAULT_ANCHORS = DESK_ANCHORS[DEFAULT_DESK_MODEL];

/** Encaixe dos extras por superfície na `desk_120`. */
export const EXTRA_ANCHORS = DEFAULT_ANCHORS.extras;

/** Extra da mesa que não cabe à esquerda do(s) monitor(es) na `desk_120`: frente à esquerda. */
export const EXTRA_DESK_FRONT_ANCHOR = DEFAULT_ANCHORS.extraFront;

/** Gabinete no chão da `desk_120`: entre os pés (face interna em x = 0,525) e a parede. */
export const PC_FLOOR_ANCHOR = DEFAULT_ANCHORS.pcFloor;

/**
 * Posição de cada slot na `desk_120` (a mesa de toda cena da rodada 1), com
 * a origem da mesa em (0, 0, 0): os mesmos objetos de `DESK_ANCHORS`; os
 * extras, na ordem de `EXTRA_SURFACE_ORDER`. A montagem usa os encaixes da
 * mesa escolhida (`DESK_ANCHORS`).
 */
export const SLOT_ANCHORS: Readonly<Record<SlotId, SlotAnchorList>> = {
  pc: [DEFAULT_ANCHORS.pc],
  monitor: [DEFAULT_ANCHORS.monitor],
  teclado: [DEFAULT_ANCHORS.keyboard],
  mouse: [DEFAULT_ANCHORS.mouse],
  tapete: [DEFAULT_ANCHORS.deskmat],
  cadeira: [DEFAULT_ANCHORS.cadeira],
  extra: [EXTRA_ANCHORS.desk, EXTRA_ANCHORS.floor, EXTRA_ANCHORS.wall],
};

export interface MarkerPlacement {
  position: Vec3;
  surface: AnchorSurface;
}

type SlotGroup = (typeof SLOT_GROUPS)[number];

/**
 * Onde fica o marcador de um grupo: na média dos encaixes dos seus slots
 * (teclado e mouse ficam entre os dois). Os encaixes vêm da cena montada,
 * com o lugar onde cada peça está ou entraria.
 */
export function getSlotGroupMarker(
  group: SlotGroup,
  slotAnchors: Readonly<Record<SlotId, SlotAnchor>>,
): MarkerPlacement {
  return {
    position: averagePosition(group.slots.map((slot) => slotAnchors[slot].position)),
    surface: slotAnchors[group.slots[0]].surface,
  };
}

function averagePosition(positions: readonly Vec3[]): Vec3 {
  const sum = positions.reduce<[number, number, number]>(
    (total, [x, y, z]) => [total[0] + x, total[1] + y, total[2] + z],
    [0, 0, 0],
  );
  const count = positions.length;
  return [sum[0] / count, sum[1] / count, sum[2] / count];
}
