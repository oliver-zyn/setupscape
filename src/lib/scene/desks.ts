import type { Vec3 } from "./anchors";

/**
 * Mesas do "Rodada 2: contrato das mesas" do STYLE_KIT. Todas têm o tampo a
 * 0,75 m e a borda de trás do tampo em z = -0,30; a origem do GLB é o centro
 * da base do tampo principal (na `desk_l`, o trecho encostado na parede).
 */
export const DESK_MODEL_IDS = [
  "desk_120",
  "desk_120_drawers",
  "desk_140",
  "desk_160",
  "desk_l",
] as const;

export type DeskModelId = (typeof DESK_MODEL_IDS)[number];

/** Retângulo no plano do tampo (x, z), em metros, no sistema do site. */
export interface TopRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Encaixes do contrato que o site usa nos periféricos. */
export type DeskSocket = "keyboard" | "mouse" | "deskmat";

export interface DeskLayout {
  /** Onde o site põe a origem do GLB. */
  origin: Vec3;
  /**
   * Largura (X) e profundidade (Z) do tampo principal, centrado na origem.
   * Na `desk_l`, sem o braço: o que fica sobre o tampo não pode ir para lá
   * só porque a caixa da mesa inclui o braço.
   */
  top: { width: number; depth: number };
  /** Encaixes relativos à origem, como no contrato. */
  sockets: Readonly<Record<DeskSocket, Vec3>>;
}

const TOP_Y = 0.75;

export const DESK_LAYOUTS: Readonly<Record<DeskModelId, DeskLayout>> = {
  desk_120: {
    origin: [0, 0, 0],
    top: { width: 1.2, depth: 0.6 },
    sockets: { keyboard: [-0.08, TOP_Y, 0.15], mouse: [0.28, TOP_Y, 0.15], deskmat: [0.1, TOP_Y, 0.1] },
  },
  desk_120_drawers: {
    origin: [0, 0, 0],
    top: { width: 1.2, depth: 0.6 },
    sockets: { keyboard: [-0.08, TOP_Y, 0.15], mouse: [0.28, TOP_Y, 0.15], deskmat: [0.1, TOP_Y, 0.1] },
  },
  desk_140: {
    origin: [0, 0, 0.05],
    top: { width: 1.4, depth: 0.7 },
    sockets: { keyboard: [-0.08, TOP_Y, 0.18], mouse: [0.28, TOP_Y, 0.18], deskmat: [0.1, TOP_Y, 0.15] },
  },
  desk_160: {
    origin: [0, 0, 0.05],
    top: { width: 1.6, depth: 0.7 },
    sockets: { keyboard: [-0.08, TOP_Y, 0.18], mouse: [0.28, TOP_Y, 0.18], deskmat: [0.1, TOP_Y, 0.15] },
  },
  desk_l: {
    origin: [0, 0, 0],
    top: { width: 1.6, depth: 0.6 },
    sockets: { keyboard: [0.02, TOP_Y, 0.15], mouse: [0.38, TOP_Y, 0.15], deskmat: [0.2, TOP_Y, 0.1] },
  },
};

/** O tampo principal no sistema do site. */
export function mainTopRect({ origin, top }: DeskLayout): TopRect {
  const [x, , z] = origin;
  return {
    minX: x - top.width / 2,
    maxX: x + top.width / 2,
    minZ: z - top.depth / 2,
    maxZ: z + top.depth / 2,
  };
}

/** O encaixe no sistema do site: a origem da mesa mais o encaixe do contrato. */
export function deskSocket({ origin, sockets }: DeskLayout, socket: DeskSocket): Vec3 {
  const [x, y, z] = sockets[socket];
  return [origin[0] + x, origin[1] + y, origin[2] + z];
}
