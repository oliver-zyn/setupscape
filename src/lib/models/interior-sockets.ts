import type { CaseModelId } from "./case-models";

/**
 * Posição de cada empty `socket_*` dos gabinetes e das peças internas, no
 * sistema do site e na escala 1 (os encaixes não giram: docs/MODELOS_3D.md,
 * "Interior do PC"). A montagem do interior usa esta tabela para ser pura e
 * igual com ou sem o GLB carregado; `interior-sockets.test.ts` confere cada
 * número contra os GLBs de `public/models/`. Mudou um modelo do interior ou
 * um gabinete: atualize a tabela junto. Sem Zod: entra no navegador.
 */

export type SocketPosition = readonly [number, number, number];

export type SocketTable = Readonly<Record<string, SocketPosition>>;

/** Os encaixes do interior de cada gabinete (e o `socket_gpu` de longe). */
export const CASE_SOCKETS: Readonly<Record<CaseModelId, SocketTable>> = {
  pc_case_mid: {
    socket_fan_front_1: [-0.001, 0.342, 0.2015],
    socket_fan_front_2: [-0.001, 0.216, 0.2015],
    socket_fan_front_3: [-0.001, 0.09, 0.2015],
    socket_fan_rear: [-0.017, 0.3485, -0.2095],
    socket_floor: [-0.001, 0.026, -0.004],
    socket_floor_vertical: [-0.001, 0.026, -0.004],
    socket_gpu: [0.017, 0.2385, -0.2095],
    socket_gpu_vertical: [-0.024, 0.1355, -0.2095],
    socket_mb_atx: [0.093, 0.4205, -0.2015],
    socket_mb_itx: [0.093, 0.4205, -0.2015],
    socket_mb_matx: [0.093, 0.4205, -0.2015],
    socket_psu: [-0.001, 0.026, -0.2095],
    socket_rad_front: [-0.001, 0.2275, 0.2015],
  },
  case_mid_mesh: {
    socket_fan_front_1: [-0.001, 0.296, 0.189],
    socket_fan_front_2: [-0.001, 0.17, 0.189],
    socket_fan_rear: [-0.017, 0.3415, -0.211],
    socket_fan_top_1: [0.018, 0.4445, -0.147],
    socket_fan_top_2: [0.018, 0.4445, -0.021],
    socket_floor: [-0.001, 0.106, -0.011],
    socket_floor_vertical: [-0.001, 0.106, -0.011],
    socket_gpu: [0.017, 0.2414, -0.211],
    socket_gpu_vertical: [-0.024, 0.126, -0.211],
    socket_mb_atx: [0.093, 0.4135, -0.203],
    socket_mb_itx: [0.093, 0.4135, -0.203],
    socket_mb_matx: [0.093, 0.4135, -0.203],
    socket_psu: [-0.001, 0.0165, -0.211],
    socket_rad_front: [-0.001, 0.2475, 0.189],
  },
  case_mid_glass: {
    socket_fan_front_1: [0.002, 0.3662, 0.215],
    socket_fan_front_2: [0.002, 0.2402, 0.215],
    socket_fan_front_3: [0.002, 0.1142, 0.215],
    socket_fan_rear: [-0.012, 0.3515, -0.211],
    socket_fan_top_1: [0.023, 0.4545, -0.147],
    socket_fan_top_2: [0.023, 0.4545, -0.021],
    socket_floor: [-0.001, 0.106, -0.0195],
    socket_floor_vertical: [-0.001, 0.106, -0.0195],
    socket_gpu: [0.022, 0.2514, -0.211],
    socket_gpu_vertical: [-0.029, 0.126, -0.211],
    socket_mb_atx: [0.098, 0.4235, -0.203],
    socket_mb_itx: [0.098, 0.4235, -0.203],
    socket_mb_matx: [0.098, 0.4235, -0.203],
    socket_psu: [-0.001, 0.0165, -0.211],
    socket_rad_front: [-0.001, 0.2475, 0.172],
  },
  case_panoramic: {
    socket_fan_bottom_1: [-0.0355, 0.042, 0.1255],
    socket_fan_bottom_2: [-0.0355, 0.042, 0.0055],
    socket_fan_bottom_3: [-0.0355, 0.042, -0.1145],
    socket_fan_rear: [-0.051, 0.2965, -0.2],
    socket_fan_top_1: [-0.068, 0.4235, 0.1255],
    socket_fan_top_2: [-0.068, 0.4235, 0.0055],
    socket_fan_top_3: [-0.068, 0.4235, -0.1145],
    socket_floor: [-0.0355, 0.042, 0.0055],
    socket_floor_vertical: [-0.0355, 0.071, 0.0055],
    socket_gpu: [-0.017, 0.1694, -0.2],
    socket_gpu_vertical: [-0.059, 0.091, -0.2],
    socket_mb_atx: [0.059, 0.3685, -0.192],
    socket_mb_itx: [0.059, 0.3685, -0.192],
    socket_mb_matx: [0.059, 0.3685, -0.192],
    socket_rad_top: [-0.068, 0.4235, 0.0055],
  },
  case_compact: {
    socket_floor: [-0.001, 0.026, -0.004],
    socket_floor_vertical: [-0.001, 0.026, -0.004],
    socket_gpu: [0.002, 0.1064, -0.1645],
    socket_gpu_vertical: [-0.009, 0.046, -0.1645],
    socket_mb_itx: [0.078, 0.2805, -0.1565],
    socket_psu: [-0.001, 0.2175, 0.0175],
  },
  case_mini: {
    socket_fan_front_1: [-0.001, 0.291, 0.1765],
    socket_fan_front_2: [-0.001, 0.165, 0.1765],
    socket_fan_rear: [-0.022, 0.2815, -0.1845],
    socket_fan_top_1: [0.013, 0.3845, -0.1205],
    socket_fan_top_2: [0.013, 0.3845, 0.0055],
    socket_floor: [-0.001, 0.101, -0.004],
    socket_gpu: [0.012, 0.1814, -0.1845],
    socket_mb_itx: [0.088, 0.3535, -0.1765],
    socket_mb_matx: [0.088, 0.3535, -0.1765],
    socket_psu: [-0.001, 0.0125, -0.1845],
    socket_rad_front: [-0.001, 0.2425, 0.1765],
  },
  case_full: {
    socket_fan_front_1: [0.002, 0.4413, 0.236],
    socket_fan_front_2: [0.002, 0.2953, 0.236],
    socket_fan_front_3: [0.002, 0.1492, 0.236],
    socket_fan_rear: [-0.002, 0.4325, -0.236],
    socket_fan_top_1: [0.033, 0.5645, -0.172],
    socket_fan_top_2: [0.033, 0.5645, -0.046],
    socket_fan_top_3: [0.033, 0.5645, 0.08],
    socket_floor: [-0.001, 0.126, -0.02],
    socket_floor_vertical: [-0.001, 0.126, -0.02],
    socket_gpu: [0.032, 0.3114, -0.236],
    socket_gpu_vertical: [-0.039, 0.146, -0.236],
    socket_mb_atx: [0.108, 0.5045, -0.228],
    socket_mb_itx: [0.108, 0.5045, -0.228],
    socket_mb_matx: [0.108, 0.5045, -0.228],
    socket_psu: [-0.001, 0.026, -0.236],
    socket_rad_front: [-0.001, 0.3275, 0.196],
    socket_rad_top: [0.033, 0.5645, -0.0345],
  },
};

/** Peças internas com encaixes: placas-mãe, GPUs, bomba e radiadores. */
export const INTERIOR_PART_SOCKETS = {
  mb_atx: {
    socket_24pin: [-0.015, -0.105, 0.2355],
    socket_cpu: [-0.0091, -0.072, 0.11],
    socket_pcie_x16: [-0.0136, -0.16, -0.008],
    socket_ram_1: [-0.0101, -0.078, 0.174],
    socket_ram_2: [-0.0101, -0.078, 0.1835],
    socket_ram_3: [-0.0101, -0.078, 0.193],
    socket_ram_4: [-0.0101, -0.078, 0.2025],
  },
  mb_matx: {
    socket_24pin: [-0.015, -0.105, 0.2355],
    socket_cpu: [-0.0091, -0.072, 0.11],
    socket_pcie_x16: [-0.0136, -0.16, -0.008],
    socket_ram_1: [-0.0101, -0.078, 0.174],
    socket_ram_2: [-0.0101, -0.078, 0.1835],
    socket_ram_3: [-0.0101, -0.078, 0.193],
    socket_ram_4: [-0.0101, -0.078, 0.2025],
  },
  mb_itx: {
    socket_24pin: [-0.015, -0.105, 0.1615],
    socket_cpu: [-0.0091, -0.072, 0.085],
    socket_pcie_x16: [-0.0136, -0.16, -0.008],
    socket_ram_1: [-0.0101, -0.078, 0.135],
    socket_ram_2: [-0.0101, -0.078, 0.1445],
  },
  gpu_1fan: {
    socket_pcie: [0, 0.0368, -0.06],
    socket_power: [0.13, 0.0313, 0.0595],
  },
  gpu_2fan: {
    socket_pcie: [0, 0.0368, -0.06],
    socket_power: [0.23, 0.0313, 0.0595],
  },
  gpu_3fan: {
    socket_pcie: [0, 0.047, -0.06],
    socket_power: [0.23, 0.0415, 0.0595],
  },
  gpu_blower: {
    socket_pcie: [0, 0.0368, -0.06],
    socket_power: [0.197, 0.0313, 0.0605],
  },
  aio_pump: {
    socket_hose_a: [-0.028, 0.046, 0.011],
    socket_hose_b: [-0.028, 0.046, -0.011],
  },
  aio_rad_120: {
    socket_hose_a: [-0.025, -0.0375, 0.0688],
    socket_hose_b: [0.025, -0.0375, 0.0688],
  },
  aio_rad_240: {
    socket_hose_a: [-0.025, -0.0375, 0.1288],
    socket_hose_b: [0.025, -0.0375, 0.1288],
  },
  aio_rad_360: {
    socket_hose_a: [-0.025, -0.0375, 0.1888],
    socket_hose_b: [0.025, -0.0375, 0.1888],
  },
} as const satisfies Readonly<Record<string, SocketTable>>;

export type InteriorSocketModelId = keyof typeof INTERIOR_PART_SOCKETS;

/** O encaixe `name` do modelo `modelId` (gabinete ou peça); `undefined` se ele não tem. */
export function socketOf(modelId: CaseModelId | InteriorSocketModelId, name: string): SocketPosition | undefined {
  const table: SocketTable | undefined =
    modelId in CASE_SOCKETS ? CASE_SOCKETS[modelId as CaseModelId] : INTERIOR_PART_SOCKETS[modelId as InteriorSocketModelId];
  return table?.[name];
}
