import type { Vec3 } from "./anchors";
import type { DrawerSide } from "./slots";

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
  "desk_160_drawers",
  "desk_l",
] as const;

export type DeskModelId = (typeof DESK_MODEL_IDS)[number];

/** A mesa da rodada 1: a de toda cena sem `mesa.modelo` ou com um modelo desconhecido. */
export const DEFAULT_DESK_MODEL: DeskModelId = "desk_120";

/** Altura do tampo de todas as mesas do contrato. */
export const DESK_TOP_Y = 0.75;

/** Retângulo no plano do tampo (x, z), em metros. */
export interface TopRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Os dois gaveteiros da `desk_160_drawers`, do chão até o tampo, relativos à
 * origem: as faces de dentro e de fora (x) do da direita, e o da esquerda é
 * o simétrico em volta da origem; a frente e o fundo (z) dos dois.
 */
export interface Pedestals {
  innerX: number;
  outerX: number;
  minZ: number;
  maxZ: number;
}

/** Encaixes (empties `socket_*`) do contrato. */
export type DeskSocket = "monitor" | "keyboard" | "mouse" | "deskmat" | "pc" | "extra" | "chair";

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
  /**
   * Gabinete no chão, embaixo do lado direito, relativo à origem: o lugar do
   * `pc_case_mid`. Um gabinete mais largo anda para a esquerda até ficar
   * longe da perna (`rightLegInnerX`). Com os dois gaveteiros (`pedestals`),
   * ao lado da mesa, à direita do gaveteiro da direita.
   */
  pcFloor: Vec3;
  /**
   * Face interna das pernas da direita (x), relativa à origem: o gabinete no
   * chão não passa dela. Com os dois gaveteiros, a face de dentro do da
   * direita: o vão embaixo do tampo acaba nela.
   */
  rightLegInnerX: number;
  /** Extra da mesa que não cabe ao lado dos monitores, relativo à origem. */
  extraFront: Vec3;
  /** Extra no chão (planta), à direita da mesa, relativo à origem. */
  extraFloor: Vec3;
  /** Braço da `desk_l`, relativo à origem (inclui o canto que é do tampo principal). */
  arm: TopRect | null;
  /** Os gaveteiros sob as duas pontas da `desk_160_drawers`, no lugar das pernas; `null` nas outras. */
  pedestals: Pedestals | null;
}

const at = (x: number, z: number): Vec3 => [x, DESK_TOP_Y, z];
const onFloor = (x: number, z: number): Vec3 => [x, 0, z];

/** Encaixes iguais na `desk_120` e na `desk_120_drawers`: o gaveteiro fica embaixo. */
const DESK_120: DeskLayout = {
  origin: [0, 0, 0],
  top: { width: 1.2, depth: 0.6 },
  sockets: {
    monitor: at(0, -0.12),
    keyboard: at(-0.08, 0.15),
    mouse: at(0.28, 0.15),
    deskmat: at(0.1, 0.1),
    pc: at(0.45, -0.05),
    extra: at(-0.48, -0.12),
    chair: onFloor(0, 0.55),
  },
  pcFloor: onFloor(0.4, -0.05),
  rightLegInnerX: 0.525,
  extraFront: at(-0.48, 0.12),
  extraFloor: onFloor(0.85, -0.1),
  arm: null,
  pedestals: null,
};

interface DeepDesk {
  width: number;
  pcX: number;
  pcFloorX: number;
  legInnerX: number;
  extraX: number;
  plantX: number;
}

/** Mesas de 70 cm de fundo: a origem anda 5 cm para a frente. */
function deep({ width, pcX, pcFloorX, legInnerX, extraX, plantX }: DeepDesk): DeskLayout {
  return {
    origin: [0, 0, 0.05],
    top: { width, depth: 0.7 },
    sockets: {
      monitor: at(0, -0.15),
      keyboard: at(-0.08, 0.18),
      mouse: at(0.28, 0.18),
      deskmat: at(0.1, 0.15),
      pc: at(pcX, -0.08),
      extra: at(extraX, -0.15),
      chair: onFloor(0, 0.6),
    },
    pcFloor: onFloor(pcFloorX, -0.08),
    rightLegInnerX: legInnerX,
    extraFront: at(extraX, 0.18),
    // A planta fica em z = -0,10 no sistema do site, como nas outras mesas.
    extraFloor: onFloor(plantX, -0.15),
    arm: null,
    pedestals: null,
  };
}

const DESK_160 = deep({ width: 1.6, pcX: 0.65, pcFloorX: 0.58, legInnerX: 0.725, extraX: -0.65, plantX: 1.05 });

/**
 * Os gaveteiros da `desk_160_drawers` (0,38 × 0,58 m), a 3 cm da borda do
 * lado e a 4 cm da de trás, como em `tools/blender/desk_120.py`. A cadeira
 * (x de -0,35 a 0,35) passa entre eles com 4 cm de folga de cada lado.
 */
const TWIN_PEDESTALS: Pedestals = { innerX: 0.39, outerX: 0.77, minZ: -0.31, maxZ: 0.27 };

export const DESK_LAYOUTS: Readonly<Record<DeskModelId, DeskLayout>> = {
  desk_120: DESK_120,
  desk_120_drawers: DESK_120,
  desk_140: deep({ width: 1.4, pcX: 0.55, pcFloorX: 0.48, legInnerX: 0.625, extraX: -0.55, plantX: 0.95 }),
  desk_160: DESK_160,
  // Os encaixes de cima são os da Reta 160. Embaixo não sobra lugar: o gabinete no chão vai ao
  // lado da mesa, 1 cm à direita do gaveteiro (0,77 + 0,01 + 0,21 / 2 no `pc_case_mid`).
  desk_160_drawers: {
    ...DESK_160,
    pcFloor: onFloor(0.885, -0.08),
    rightLegInnerX: TWIN_PEDESTALS.innerX,
    pedestals: TWIN_PEDESTALS,
  },
  desk_l: {
    origin: [0, 0, 0],
    top: { width: 1.6, depth: 0.6 },
    // O posto de trabalho anda 0,10 m para a direita: a cadeira não bate no braço.
    sockets: {
      monitor: at(0.1, -0.12),
      keyboard: at(0.02, 0.15),
      mouse: at(0.38, 0.15),
      deskmat: at(0.2, 0.1),
      pc: at(0.65, -0.05),
      extra: at(-0.55, 0.35),
      chair: onFloor(0.1, 0.55),
    },
    pcFloor: onFloor(0.58, -0.05),
    rightLegInnerX: 0.725,
    // O extra já fica no braço, longe dos monitores: não há para onde ir.
    extraFront: at(-0.55, 0.35),
    extraFloor: onFloor(1.05, -0.1),
    arm: { minX: -0.8, maxX: -0.3, minZ: -0.3, maxZ: 0.7 },
    pedestals: null,
  },
};

/**
 * A única mesa com o gaveteiro de um lado: o lado dele (`mesa.gaveteiro`) só
 * vale nela. A `desk_160_drawers`, com um de cada lado, é simétrica.
 */
export const DRAWERS_DESK: DeskModelId = "desk_120_drawers";

/**
 * O gaveteiro fica à direita: a `desk_120_drawers` com `gaveteiro: "direita"`.
 * A mesa toda é desenhada espelhada em X (pernas e travessas são simétricas),
 * e o que dependia do lado dele (fita sob o tampo, gabinete no chão) troca de
 * lado. Em qualquer outra mesa, ou sem o campo, falso.
 */
export function drawersOnRight(desk: DeskModelId, gaveteiro: DrawerSide | undefined): boolean {
  return desk === DRAWERS_DESK && gaveteiro === "direita";
}

export function isDeskModelId(modelo: string): modelo is DeskModelId {
  return (DESK_MODEL_IDS as readonly string[]).includes(modelo);
}

/** A mesa da cena; um modelo que o site não conhece cai na `desk_120`. */
export function resolveDeskModel(modelo: string): DeskModelId {
  return isDeskModelId(modelo) ? modelo : DEFAULT_DESK_MODEL;
}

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

/** Um ponto relativo à origem da mesa, no sistema do site. */
export function onDesk({ origin }: DeskLayout, [x, y, z]: Vec3): Vec3 {
  return [origin[0] + x, origin[1] + y, origin[2] + z];
}

/**
 * Como `onDesk`, arredondado ao nanômetro: a planta sempre esteve em
 * z = -0,10 exato, e 0,05 + (-0,15) daria -0,09999999999999999. Os outros
 * encaixes continuam com a soma de `onDesk`, sem mudar nenhum bit.
 */
export function onDeskRounded(desk: DeskLayout, point: Vec3): Vec3 {
  const [x, y, z] = onDesk(desk, point);
  return [toNanometer(x), toNanometer(y), toNanometer(z)];
}

/** Arredondado ao nanômetro: tira o resto de ponto flutuante de uma soma de medidas. */
export function toNanometer(value: number): number {
  return Math.round(value * 1e9) / 1e9;
}

/** O encaixe no sistema do site: a origem da mesa mais o encaixe do contrato. */
export function deskSocket(desk: DeskLayout, socket: DeskSocket): Vec3 {
  return onDesk(desk, desk.sockets[socket]);
}
