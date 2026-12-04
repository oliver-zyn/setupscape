import type { Scene } from "./schema";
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

/** Uma ou mais posições por slot, na ordem em que os itens ocupam. */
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

/**
 * Posição de cada slot com a origem da mesa em (0, 0, 0). Os encaixes da mesa
 * seguem a tabela "Contrato com o site" do STYLE_KIT; os extras são o encaixe
 * livre da mesa, o chão à esquerda (planta) e a parede de fundo (pôster).
 */
export const SLOT_ANCHORS: Readonly<Record<SlotId, SlotAnchorList>> = {
  pc: [onDesk(0.45, -0.05)],
  monitor: [onDesk(0, -0.12)],
  teclado: [onDesk(-0.08, 0.15)],
  mouse: [onDesk(0.28, 0.15)],
  cadeira: [{ position: [0, 0, 0.55], rotationY: Math.PI, surface: "floor" }],
  extra: [
    onDesk(-0.48, -0.12),
    { position: [-0.85, 0, -0.1], rotationY: 0, surface: "floor" },
    { position: [-0.5, 1.3, ROOM.backWallZ], rotationY: 0, surface: "wall" },
  ],
};

export interface MarkerPlacement {
  position: Vec3;
  surface: AnchorSurface;
}

type SlotGroup = (typeof SLOT_GROUPS)[number];

/**
 * Onde fica o marcador de um grupo: na média das próximas posições livres dos
 * seus slots (teclado e mouse ficam entre os dois encaixes). Slot cheio marca
 * a última posição, onde a pessoa troca o item.
 */
export function getSlotGroupMarker(
  group: SlotGroup,
  scene: Scene,
): MarkerPlacement {
  const positions = group.slots.map(
    (slot) => nextFreeAnchor(slot, scene).position,
  );
  return {
    position: averagePosition(positions),
    surface: nextFreeAnchor(group.slots[0], scene).surface,
  };
}

function nextFreeAnchor(slot: SlotId, scene: Scene): SlotAnchor {
  const anchors = SLOT_ANCHORS[slot];
  const used = scene.itens.filter((item) => item.slot === slot).length;
  return anchors[Math.min(used, anchors.length - 1)] ?? anchors[0];
}

function averagePosition(positions: readonly Vec3[]): Vec3 {
  const sum = positions.reduce<[number, number, number]>(
    (total, [x, y, z]) => [total[0] + x, total[1] + y, total[2] + z],
    [0, 0, 0],
  );
  const count = positions.length;
  return [sum[0] / count, sum[1] / count, sum[2] / count];
}
