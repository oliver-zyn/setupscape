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
  width: 1.2,
  depth: 0.6,
  topHeight: 0.75,
} as const;

/** Folga entre o fundo do tampo e a parede de fundo. */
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

const onDesk = (x: number, z: number): SlotAnchor => ({
  position: [x, DESK.topHeight, z],
  rotationY: 0,
  surface: "desk",
});

/** Ordem em que o marcador dos extras visita as superfícies livres. */
export const EXTRA_SURFACE_ORDER = ["desk", "floor", "wall"] as const satisfies readonly AnchorSurface[];

/**
 * Encaixe dos extras por superfície (`EXTRA_SURFACES` de `edit.ts`): o
 * encaixe livre da mesa, o chão à direita da mesa (planta) e a parede de
 * fundo (pôster, com a borda de baixo a 1,30 m).
 */
export const EXTRA_ANCHORS: Readonly<Record<AnchorSurface, SlotAnchor>> = {
  desk: onDesk(-0.48, -0.12),
  // À direita da mesa: à esquerda, a cadeira esconde a planta na vista 3/4.
  floor: { position: [0.85, 0, -0.1], rotationY: 0, surface: "floor" },
  wall: { position: [-0.5, 1.3, ROOM.backWallZ], rotationY: 0, surface: "wall" },
};

/** Extra da mesa que não cabe à esquerda do(s) monitor(es): frente à esquerda do tampo. */
export const EXTRA_DESK_FRONT_ANCHOR: SlotAnchor = onDesk(-0.48, 0.12);

/**
 * Gabinete que não cabe à direita do(s) monitor(es): no chão, embaixo do lado
 * direito da mesa, entre os pés (face interna em x = 0,525) e a parede de
 * fundo. A GPU vai junto, no mesmo encaixe do gabinete.
 */
export const PC_FLOOR_ANCHOR: SlotAnchor = {
  position: [0.4, 0, -0.05],
  rotationY: 0,
  surface: "floor",
};

/**
 * Posição de cada slot com a origem da mesa em (0, 0, 0). Os encaixes da mesa
 * seguem a tabela "Contrato com o site" do STYLE_KIT; os extras vêm de
 * `EXTRA_ANCHORS`, na ordem de `EXTRA_SURFACE_ORDER`.
 */
export const SLOT_ANCHORS: Readonly<Record<SlotId, SlotAnchorList>> = {
  pc: [onDesk(0.45, -0.05)],
  monitor: [onDesk(0, -0.12)],
  teclado: [onDesk(-0.08, 0.15)],
  mouse: [onDesk(0.28, 0.15)],
  // `socket_deskmat`: o desk mat; o mousepad vai para baixo do mouse (`assembly-peripherals.ts`).
  tapete: [onDesk(0.1, 0.1)],
  cadeira: [{ position: [0, 0, 0.55], rotationY: Math.PI, surface: "floor" }],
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
