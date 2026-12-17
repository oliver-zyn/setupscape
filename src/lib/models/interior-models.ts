import type { CaseModelId } from "./case-models";
import type { ModelCategory } from "./contract";

/**
 * Peças internas do PC do STYLE_KIT.md ("Interior do PC", tarefa 012): os ids
 * por categoria, o que cada gabinete aceita e as regras para pôr as peças nos
 * encaixes (giros, cabos e mangueiras). Tudo no sistema do site (Y para cima,
 * frente para +Z, vidro em -X), na escala 1: os encaixes acompanham a escala e
 * o espelhamento do gabinete, as peças não herdam a escala. Sem Zod: entra no
 * navegador. Conferido contra o manifesto e os GLBs em `interior-models.test.ts`.
 */

type Triple = readonly [number, number, number];

export const MOTHERBOARD_MODEL_IDS = ["mb_atx", "mb_matx", "mb_itx"] as const;
export const CPU_COOLER_MODEL_IDS = ["cooler_tower", "cooler_tower_dual", "cooler_low", "aio_pump"] as const;
export const RADIATOR_MODEL_IDS = ["aio_rad_120", "aio_rad_240", "aio_rad_360"] as const;
export const RAM_MODEL_IDS = ["ram_stick", "ram_stick_rgb"] as const;
export const PSU_MODEL_IDS = ["psu_atx", "psu_sfx"] as const;
export const CASE_FAN_MODEL_IDS = ["fan_120", "fan_120_rgb", "fan_140", "fan_140_rgb"] as const;
export const CABLE_MODEL_IDS = ["cable_24pin", "cable_pcie", "cable_pcie_angled", "cable_pcie_vertical"] as const;
export const GPU_RISER_MODEL_IDS = ["gpu_riser"] as const;
/** As GPUs do interior: as duas revisadas (mesmo id e contrato de antes) e as duas novas. */
export const INTERIOR_GPU_MODEL_IDS = ["gpu_2fan", "gpu_3fan", "gpu_1fan", "gpu_blower"] as const;

export type MotherboardModelId = (typeof MOTHERBOARD_MODEL_IDS)[number];
export type CpuCoolerModelId = (typeof CPU_COOLER_MODEL_IDS)[number];
export type RadiatorModelId = (typeof RADIATOR_MODEL_IDS)[number];
export type CaseFanModelId = (typeof CASE_FAN_MODEL_IDS)[number];
export type CableModelId = (typeof CABLE_MODEL_IDS)[number];

/** Os ids de cada categoria nova do manifesto (as GPUs seguem na categoria gpu). */
export const INTERIOR_MODELS_BY_CATEGORY = {
  motherboard: MOTHERBOARD_MODEL_IDS,
  cpu_cooler: CPU_COOLER_MODEL_IDS,
  radiator: RADIATOR_MODEL_IDS,
  ram: RAM_MODEL_IDS,
  psu: PSU_MODEL_IDS,
  case_fan: CASE_FAN_MODEL_IDS,
  cable: CABLE_MODEL_IDS,
  gpu_riser: GPU_RISER_MODEL_IDS,
} as const satisfies Partial<Record<ModelCategory, readonly string[]>>;

export type InteriorCategory = keyof typeof INTERIOR_MODELS_BY_CATEGORY;

export const INTERIOR_CATEGORIES = Object.keys(INTERIOR_MODELS_BY_CATEGORY) as InteriorCategory[];

/** Tamanhos de placa-mãe, do maior para o menor; cada um tem o socket_mb_<tamanho> no gabinete. */
export const BOARD_SIZES = ["atx", "matx", "itx"] as const;

export type BoardSize = (typeof BOARD_SIZES)[number];

export const MOTHERBOARD_OF: Readonly<Record<BoardSize, MotherboardModelId>> = {
  atx: "mb_atx",
  matx: "mb_matx",
  itx: "mb_itx",
};

/** Slots de memória (socket_ram_1 a socket_ram_N) de cada placa. */
export const RAM_SLOTS: Readonly<Record<BoardSize, number>> = { atx: 4, matx: 4, itx: 2 };

/** Encaixes da placa-mãe: o cooler (ou a bomba) no socket_cpu, a GPU no slot e o cabo de 24 pinos. */
export const MOTHERBOARD_SOCKETS = {
  cpu: "socket_cpu",
  pcie: "socket_pcie_x16",
  power: "socket_24pin",
} as const;

export function ramSocket(slot: number): string {
  return `socket_ram_${slot}`;
}

export function boardSocket(size: BoardSize): string {
  return `socket_mb_${size}`;
}

/** Encaixes das GPUs: socket_pcie (a borda dos contatos) e socket_power (a face dos conectores). */
export const GPU_SOCKETS = { pcie: "socket_pcie", power: "socket_power" } as const;

/** Conectores de energia de 8 pinos de cada GPU (os cabos PCIe têm dois plugues). */
export const GPU_POWER_PLUGS: Readonly<Record<(typeof INTERIOR_GPU_MODEL_IDS)[number], 1 | 2>> = {
  gpu_2fan: 2,
  gpu_3fan: 2,
  gpu_1fan: 1,
  gpu_blower: 1,
};

/**
 * Nas GPUs de um conector, o site desloca o cabo PCIe este tanto (meio passo de
 * plugue) para a ponta da GPU, no Z do gabinete (no slot e na vertical, a ponta
 * fica em +Z): um plugue no conector e o outro de fora.
 */
export const SINGLE_PLUG_SHIFT = 0.0115;

/** Saídas da bomba e dos radiadores, nas pontas, onde a mangueira começa. */
export const HOSE_SOCKETS = ["socket_hose_a", "socket_hose_b"] as const;

/** Partes da bomba: o site mostra uma ou outra (anel aceso ou tela). */
export const PUMP_PARTS = ["part_pump_ring", "part_pump_screen"] as const;

/** Ventoinhas de cada radiador; o comprimento é ventoinhas x 0,12 + 0,035 m. */
export const RADIATOR_FANS: Readonly<Record<RadiatorModelId, 1 | 2 | 3>> = {
  aio_rad_120: 1,
  aio_rad_240: 2,
  aio_rad_360: 3,
};

/** Lado de cada ventoinha de gabinete (m). */
export const CASE_FAN_SIZE: Readonly<Record<CaseFanModelId, 0.12 | 0.14>> = {
  fan_120: 0.12,
  fan_120_rgb: 0.12,
  fan_140: 0.14,
  fan_140_rgb: 0.14,
};

/** Nó do interior simplificado de cada gabinete: o site o esconde quando monta as peças. */
export const INTERIOR_LOD_SUFFIX = "_lod_interior";

export function lodInteriorNode(caseId: CaseModelId): string {
  return `${caseId}${INTERIOR_LOD_SUFFIX}`;
}

export interface CaseInterior {
  /** Placas que cabem, da maior para a menor, todas no mesmo ponto. */
  boards: readonly BoardSize[];
  /** Fonte do socket_psu (null: sem fonte à vista, a do panorâmico fica na câmara fechada). */
  psu: "psu_atx" | "psu_sfx" | null;
  /** Lado das ventoinhas dos socket_fan_front_N (o full leva as de 140 mm). */
  frontFan: 0.12 | 0.14;
  /** Maior radiador (ventoinhas) no socket_rad_top e no socket_rad_front; 0: sem o encaixe. */
  radiatorTop: 0 | 1 | 2 | 3;
  radiatorFront: 0 | 1 | 2 | 3;
  /** O cooler torre (e o duplo) cabe até o vidro; senão, só o cooler baixo ou o AIO. */
  tower: boolean;
  /** Tem o socket_gpu_vertical (o riser e a GPU na vertical) e o socket_floor_vertical. */
  verticalGpu: boolean;
  /** Encaixes de ventoinha que ficam vazios com radiador na frente. */
  radiatorFrontBlocks: readonly string[];
  /** Cabo da GPU no slot: o de plugue em L nos estreitos, onde a curva do cable_pcie passaria do vidro. */
  pcieCable: "cable_pcie" | "cable_pcie_angled";
}

/**
 * O que cada gabinete aceita no interior detalhado. `tools/blender/interior_set.py`
 * monta todas essas combinações, confere que nada se cruza e que as regras dele
 * (cooler, radiadores, ventoinhas, cabo) batem com esta tabela: mude os dois juntos.
 */
export const CASE_INTERIOR: Readonly<Record<CaseModelId, CaseInterior>> = {
  pc_case_mid: {
    boards: ["atx", "matx", "itx"],
    psu: "psu_atx",
    frontFan: 0.12,
    radiatorTop: 0,
    radiatorFront: 3,
    tower: true,
    verticalGpu: true,
    radiatorFrontBlocks: [],
    pcieCable: "cable_pcie",
  },
  case_mid_mesh: {
    boards: ["atx", "matx", "itx"],
    psu: "psu_atx",
    frontFan: 0.12,
    radiatorTop: 0,
    radiatorFront: 2,
    tower: true,
    verticalGpu: true,
    radiatorFrontBlocks: [],
    pcieCable: "cable_pcie",
  },
  case_mid_glass: {
    boards: ["atx", "matx", "itx"],
    psu: "psu_atx",
    frontFan: 0.12,
    radiatorTop: 0,
    radiatorFront: 2,
    tower: true,
    verticalGpu: true,
    radiatorFrontBlocks: [],
    pcieCable: "cable_pcie",
  },
  case_panoramic: {
    boards: ["atx", "matx", "itx"],
    psu: null,
    frontFan: 0.12,
    radiatorTop: 3,
    radiatorFront: 0,
    tower: true,
    verticalGpu: true,
    radiatorFrontBlocks: [],
    pcieCable: "cable_pcie",
  },
  case_compact: {
    boards: ["itx"],
    psu: "psu_sfx",
    frontFan: 0.12,
    radiatorTop: 0,
    radiatorFront: 0,
    tower: false,
    verticalGpu: true,
    radiatorFrontBlocks: [],
    pcieCable: "cable_pcie_angled",
  },
  case_mini: {
    boards: ["matx", "itx"],
    psu: "psu_atx",
    frontFan: 0.12,
    radiatorTop: 0,
    radiatorFront: 2,
    tower: true,
    verticalGpu: false,
    radiatorFrontBlocks: ["socket_fan_top_2"],
    pcieCable: "cable_pcie_angled",
  },
  case_full: {
    boards: ["atx", "matx", "itx"],
    psu: "psu_atx",
    frontFan: 0.14,
    radiatorTop: 3,
    radiatorFront: 3,
    tower: true,
    verticalGpu: true,
    radiatorFrontBlocks: [],
    pcieCable: "cable_pcie",
  },
};

/** Giro de three.js: [x, y, z, ordem]. */
export type EulerTuple = readonly [number, number, number, "XYZ" | "ZYX"];

const HALF_PI = Math.PI / 2;

/**
 * Giros das peças nos encaixes. As outras entram sem giro: placa-mãe, cooler,
 * bomba (saídas para cima), memória, fonte (ventoinha para baixo), riser e
 * cabos. Ventoinhas e radiadores vêm montados no teto (face de montagem para
 * cima); o giro deixa o corpo deles dentro do gabinete.
 */
export const INTERIOR_TURNS = {
  fanTop: [0, 0, 0, "XYZ"],
  fanFront: [HALF_PI, 0, 0, "XYZ"],
  fanRear: [-HALF_PI, 0, 0, "XYZ"],
  fanBottom: [Math.PI, 0, 0, "XYZ"],
  radiatorTop: [0, 0, 0, "XYZ"],
  /** Na frente, com o tanque das saídas em cima. */
  radiatorFront: [HALF_PI, Math.PI, 0, "XYZ"],
  /** No slot da placa-mãe: o socket_pcie da GPU no socket_pcie_x16. */
  gpuSlot: [0, -HALF_PI, 0, "XYZ"],
  /** Na vertical: o socket_pcie da GPU no socket_gpu_vertical, ventoinhas para o vidro, conectores para cima. */
  gpuVertical: [0, -HALF_PI, -HALF_PI, "ZYX"],
} as const satisfies Record<string, EulerTuple>;

/** Lugar de uma ventoinha pelo nome do encaixe (socket_fan_<lugar>_N ou socket_fan_rear). */
export function fanTurnOf(socket: string): EulerTuple | undefined {
  const where = /^socket_fan_(front|rear|top|bottom)(_\d+)?$/.exec(socket)?.[1];
  if (where === "front") return INTERIOR_TURNS.fanFront;
  if (where === "rear") return INTERIOR_TURNS.fanRear;
  if (where === "top") return INTERIOR_TURNS.fanTop;
  if (where === "bottom") return INTERIOR_TURNS.fanBottom;
  return undefined;
}

export type PcieCableId = "cable_pcie" | "cable_pcie_angled" | "cable_pcie_vertical";

/**
 * Descida dos cabos PCIe, na altura (y) relativa ao plugue, sem ajuste: `top` é
 * o topo da fita reta (origem do nó <id>_drop) e `floor`, o passa-cabo (origem
 * do nó <id>_foot). Os dois nós são filhos do <id>_body, só com translação.
 */
export const PCIE_CABLE_DROP: Readonly<Record<PcieCableId, { top: number; floor: number }>> = {
  cable_pcie: { top: -0.015, floor: -0.15 },
  cable_pcie_angled: { top: 0, floor: -0.15 },
  cable_pcie_vertical: { top: 0.028, floor: -0.14 },
};

/** Piso de cada cabo PCIe no gabinete: o do slot e o da GPU na vertical. */
export const PCIE_CABLE_FLOOR: Readonly<Record<PcieCableId, "socket_floor" | "socket_floor_vertical">> = {
  cable_pcie: "socket_floor",
  cable_pcie_angled: "socket_floor",
  cable_pcie_vertical: "socket_floor_vertical",
};

export function cableDropNode(cable: PcieCableId): string {
  return `${cable}_drop`;
}

export function cableFootNode(cable: PcieCableId): string {
  return `${cable}_foot`;
}

/**
 * Ajuste do cabo PCIe posto no socket_power (y do mundo `powerY`) para a
 * descida terminar no piso (`floorY`, o y do socket de PCIE_CABLE_FLOOR): o
 * <id>_foot vai para `footY` e o <id>_drop estica `dropScaleY` em y. Plugues,
 * curva e passa-cabo não deformam.
 */
export function pcieCablePose(
  cable: PcieCableId,
  powerY: number,
  floorY: number,
): { dropScaleY: number; footY: number } {
  const { top, floor } = PCIE_CABLE_DROP[cable];
  const footY = floorY - powerY;
  if (footY >= top) throw new Error(`${cable}: o piso fica acima do começo da descida`);
  return { dropScaleY: (top - footY) / (top - floor), footY };
}

/**
 * Mangueiras do water cooler (não são GLB: o site desenha). Para cada par de
 * saídas, uma CatmullRomCurve3 centrípeta pelos pontos de `hoseControlPoints`
 * e um TubeGeometry de `radius`, `tubularSegments` e `radialSegments`.
 */
export const HOSE = {
  radius: 0.006,
  /** Trecho reto na direção de cada saída: da bomba e do radiador. */
  pumpStub: 0.012,
  radiatorStub: 0.03,
  /** Quanto o meio da mangueira se afasta da placa (para o vidro), por cima das memórias. */
  lift: 0.03,
  /** Afastamento a mais da mangueira de fora, para as duas não se tocarem. */
  spread: 0.016,
  tubularSegments: 48,
  radialSegments: 10,
} as const;

/** Direção das saídas sem giro: as da bomba para cima, as do radiador para baixo (girar com a peça). */
export const PUMP_OUTLET: Triple = [0, 1, 0];
export const RADIATOR_OUTLET: Triple = [0, -1, 0];

function add(a: Triple, b: Triple, k = 1): Triple {
  return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
}

function distance(a: Triple, b: Triple): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function dot(a: Triple, b: Triple): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/**
 * Os pontos das duas mangueiras, em coordenadas do gabinete: [A, A + a x
 * pumpStub, M, B + b x radiatorStub, B], com A e B as saídas da bomba e do
 * radiador, a e b as direções delas (já giradas) e M o meio dos dois do meio
 * afastado da placa por `lift` na direção `away` (-X; +X no gabinete
 * espelhado). A saída da bomba mais perto do radiador vai na saída do
 * radiador mais perto da placa; a outra mangueira passa por fora, com
 * `spread` a mais.
 */
export function hoseControlPoints(
  pump: readonly [Triple, Triple],
  pumpOut: Triple,
  radiator: readonly [Triple, Triple],
  radiatorOut: Triple,
  away: Triple = [-1, 0, 0],
): [Triple[], Triple[]] {
  const center: Triple = [
    (radiator[0][0] + radiator[1][0]) / 2,
    (radiator[0][1] + radiator[1][1]) / 2,
    (radiator[0][2] + radiator[1][2]) / 2,
  ];
  const pumpEnds = [...pump].sort((a, b) => distance(a, center) - distance(b, center));
  const radiatorEnds = [...radiator].sort((a, b) => dot(a, away) - dot(b, away));
  const paths = pumpEnds.map((a, index) => {
    const b = radiatorEnds[index] as Triple;
    const a1 = add(a, pumpOut, HOSE.pumpStub);
    const b1 = add(b, radiatorOut, HOSE.radiatorStub);
    const middle = add(
      [(a1[0] + b1[0]) / 2, (a1[1] + b1[1]) / 2, (a1[2] + b1[2]) / 2],
      away,
      HOSE.lift + index * HOSE.spread,
    );
    return [a, a1, middle, b1, b];
  });
  return [paths[0] as Triple[], paths[1] as Triple[]];
}
