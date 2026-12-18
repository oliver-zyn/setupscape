import { ROOM, type Vec3 } from "./anchors";

/**
 * Superfícies planas do quarto, como o site as desenha: o quarto em planos
 * (o substituto do `room_basic`) e a continuação dele para os lados abertos.
 * Só dados, sem React: a cena desenha e os testes conferem as mesmas peças.
 */

export type RoomSurfaceKind = "floor" | "wall";

/** Um retângulo plano, como um `<planeGeometry>` com a face para +Z antes do giro. */
export interface RoomPatch {
  kind: RoomSurfaceKind;
  /** Centro do retângulo. */
  position: Vec3;
  /** Giro em ângulos de Euler (ordem XYZ), em radianos. */
  rotation: Vec3;
  /** Largura (X local) e altura (Y local), em metros. */
  size: readonly [width: number, height: number];
}

/** Uma caixa alinhada aos eixos: centro e medidas em X, Y e Z. */
export interface RoomBox {
  position: Vec3;
  size: Vec3;
}

/** Acabamento de uma superfície: cor sRGB em hex e aspereza; nenhuma é metálica. */
export interface SurfaceFinish {
  color: string;
  roughness: number;
}

/**
 * Chão do `room_basic` (material `room_basic_floor`, cor `floor` da paleta
 * de docs/MODELOS_3D.md). A continuação e o quarto em planos usam o mesmo, para não
 * aparecer emenda; um teste confere com o GLB.
 */
export const ROOM_FLOOR_FINISH: SurfaceFinish = { color: "#d6d1c7", roughness: 0.8 };
/** Rodapé do `room_basic` (`room_basic_trim`, cor `body_light`). */
export const ROOM_TRIM_FINISH: SurfaceFinish = { color: "#f1f1f1", roughness: 0.7 };
/** Aspereza do `paint_main` das paredes; a cor é a da cena (`quarto.cor_parede`). */
export const ROOM_WALL_ROUGHNESS = 0.9;

/** Rodapé do `room_basic` nas duas paredes: altura e espessura, em metros. */
export const ROOM_BASEBOARD = { height: 0.08, thickness: 0.012 } as const;

/**
 * Quanto o chão e as paredes continuam além do quarto: bem mais que o
 * alcance da câmera, para nenhuma vista, em nenhum formato de tela, ver o
 * fundo além das bordas do quarto.
 */
export const SURROUND_REACH = 20;

const QUARTER_TURN = Math.PI / 2;
const LEFT_X = ROOM.leftWallX;
const RIGHT_X = ROOM.leftWallX + ROOM.width;
const BACK_Z = ROOM.backWallZ;
const FRONT_Z = ROOM.backWallZ + ROOM.depth;
const TOP_Y = ROOM.wallHeight;

/** Chão em y = 0, com a face para cima, de `x0` a `x1` e de `z0` a `z1`. */
function floorPatch(x0: number, x1: number, z0: number, z1: number): RoomPatch {
  return {
    kind: "floor",
    position: [(x0 + x1) / 2, 0, (z0 + z1) / 2],
    rotation: [-QUARTER_TURN, 0, 0],
    size: [x1 - x0, z1 - z0],
  };
}

/** Parede de fundo, com a face para +Z, de `x0` a `x1` e de `y0` a `y1`. */
function backWallPatch(x0: number, x1: number, y0: number, y1: number): RoomPatch {
  return {
    kind: "wall",
    position: [(x0 + x1) / 2, (y0 + y1) / 2, BACK_Z],
    rotation: [0, 0, 0],
    size: [x1 - x0, y1 - y0],
  };
}

/** Parede da esquerda, com a face para +X, de `z0` a `z1` e de `y0` a `y1`. */
function leftWallPatch(z0: number, z1: number, y0: number, y1: number): RoomPatch {
  return {
    kind: "wall",
    position: [LEFT_X, (y0 + y1) / 2, (z0 + z1) / 2],
    rotation: [0, QUARTER_TURN, 0],
    size: [z1 - z0, y1 - y0],
  };
}

/** O quarto do contrato em planos: chão, parede de fundo e parede da esquerda. */
export const ROOM_PATCHES: readonly RoomPatch[] = [
  floorPatch(LEFT_X, RIGHT_X, BACK_Z, FRONT_Z),
  backWallPatch(LEFT_X, RIGHT_X, 0, TOP_Y),
  leftWallPatch(BACK_Z, FRONT_Z, 0, TOP_Y),
];

/**
 * A continuação do quarto, sem sobrepor nada dele: o chão segue para a
 * direita e para a frente (os lados abertos), a parede de fundo para a
 * direita e para cima, a da esquerda para a frente e para cima. Nos mesmos
 * planos e no mesmo acabamento, parece um quarto maior; sem ela, a câmera
 * via o fundo da cena (uma quina clara) além da borda do chão e das paredes.
 */
export const SURROUND_PATCHES: readonly RoomPatch[] = [
  floorPatch(RIGHT_X, RIGHT_X + SURROUND_REACH, BACK_Z, FRONT_Z + SURROUND_REACH),
  floorPatch(LEFT_X, RIGHT_X, FRONT_Z, FRONT_Z + SURROUND_REACH),
  backWallPatch(RIGHT_X, RIGHT_X + SURROUND_REACH, 0, TOP_Y + SURROUND_REACH),
  backWallPatch(LEFT_X, RIGHT_X, TOP_Y, TOP_Y + SURROUND_REACH),
  leftWallPatch(FRONT_Z, FRONT_Z + SURROUND_REACH, 0, TOP_Y + SURROUND_REACH),
  leftWallPatch(BACK_Z, FRONT_Z, TOP_Y, TOP_Y + SURROUND_REACH),
];

/**
 * O rodapé do `room_basic` continuado junto com as paredes: o de fundo para
 * a direita, o da esquerda para a frente, colados no plano de cada parede.
 */
export const SURROUND_BASEBOARDS: readonly RoomBox[] = [
  {
    position: [
      RIGHT_X + SURROUND_REACH / 2,
      ROOM_BASEBOARD.height / 2,
      BACK_Z + ROOM_BASEBOARD.thickness / 2,
    ],
    size: [SURROUND_REACH, ROOM_BASEBOARD.height, ROOM_BASEBOARD.thickness],
  },
  {
    position: [
      LEFT_X + ROOM_BASEBOARD.thickness / 2,
      ROOM_BASEBOARD.height / 2,
      FRONT_Z + SURROUND_REACH / 2,
    ],
    size: [ROOM_BASEBOARD.thickness, ROOM_BASEBOARD.height, SURROUND_REACH],
  },
];
