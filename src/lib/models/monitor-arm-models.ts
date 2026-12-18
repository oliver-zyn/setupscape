import type { MonitorModelId } from "./monitor-models";

/**
 * Braço articulado de monitor (docs/MODELOS_3D.md, "Braço de monitor"): um
 * poste preso por grampo na borda de trás do tampo, com um ou dois braços
 * de dois segmentos. O site posa as juntas pelos nomes dos nós
 * do GLB (`armNodes`) para a placa VESA encostar na traseira do monitor. Sem
 * Zod: entra no navegador. As medidas são conferidas contra os GLBs em
 * `monitor-arm-models.test.ts`.
 */
export const MONITOR_ARM_MODEL_IDS = ["monitor_arm_single", "monitor_arm_double"] as const;

export type MonitorArmModelId = (typeof MONITOR_ARM_MODEL_IDS)[number];

/** Um braço (simples) ou dois no mesmo poste (duplo). */
export type MonitorArmKind = "single" | "double";

export const MONITOR_ARM_MODEL_OF: Readonly<Record<MonitorArmKind, MonitorArmModelId>> = {
  single: "monitor_arm_single",
  double: "monitor_arm_double",
};

/** Medidas do braço, em metros, no sistema do site (Y para cima, frente +Z). */
export const MONITOR_ARM = {
  /** L1: do eixo do poste ao eixo do cotovelo. */
  lowerLength: 0.25,
  /** L2: do eixo do cotovelo ao pivô do punho. */
  upperLength: 0.25,
  /** Do pivô do punho à face da placa VESA (o centro da placa fica na altura do pivô). */
  headReach: 0.06,
  /** O pivô do segmento de cima fica isto acima do eixo do de baixo. */
  elbowRise: 0.036,
  /** Faixa do centro do colar, acima do tampo (do pé à tampa do poste, com folga). */
  collarMin: 0.051,
  collarMax: 0.463,
  /** No duplo, o centro do colar 2 fica pelo menos isto acima do colar 1. */
  collarGap: 0.052,
  /** Arfagem máxima do segmento de cima, para cima ou para baixo (35°). */
  pitchLimit: (35 * Math.PI) / 180,
  /** O eixo do poste fica isto à frente da borda de trás do tampo. */
  edgeOffset: 0.035,
  /** O eixo do cotovelo vai no máximo isto atrás do eixo do poste (a parede fica 0,055 atrás). */
  elbowBehindPole: 0.031,
  /** Raio da coluna do cotovelo. */
  elbowRadius: 0.024,
  /** Raio do colar em volta do poste. */
  collarRadius: 0.028,
  /**
   * Menor distância, na horizontal, do eixo do poste ao pivô do punho: o
   * braço dobrado, com a placa 0,12 à frente do poste.
   */
  minWristDistance: 0.06,
  /** Topo do poste acima do tampo. */
  poleTop: 0.5,
  /** Grampo em C, relativo à origem: meia largura, fundo do manípulo e placas de trás e de cima. */
  clamp: { halfWidth: 0.035, bottom: -0.068, back: -0.043, front: 0.042 },
  /**
   * Parte do grampo embaixo do tampo (mordente, sapata e manípulo): só até
   * esta distância à frente da borda de trás.
   */
  clampUnderReach: 0.024,
  /** Lado da placa VESA (100 × 100) e espessura dela com o suporte atrás. */
  plateSize: 0.11,
  plateDepth: 0.008,
  /** Pose de repouso do GLB: o centro de cada colar. */
  restCollars: {
    monitor_arm_single: [0.25],
    monitor_arm_double: [0.19, 0.31],
  } satisfies Readonly<Record<MonitorArmModelId, readonly number[]>>,
} as const;

/** Os nós que o site posa no braço `index` (1 ou 2), do poste à placa. */
export function armNodes(index: 1 | 2): {
  lower: string;
  upper: string;
  head: string;
  socket: string;
} {
  return {
    lower: `arm_${index}_lower`,
    upper: `arm_${index}_upper`,
    head: `arm_${index}_head`,
    socket: `socket_vesa_${index}`,
  };
}

/** Ponto VESA de um monitor da família, relativo à origem dele (centro da base), sem escala. */
export interface MonitorVesa {
  /** Altura do centro do painel em paisagem: escala com o y do catálogo. */
  y: number;
  /** Centro da traseira da carcaça atrás do centro do painel: a profundidade não escala. */
  z: number;
}

/**
 * Ponto VESA de cada monitor da família, medido nos GLBs (tabela em
 * docs/MODELOS_3D.md): o centro da traseira da carcaça atrás do centro do painel, em
 * paisagem. A frente da tela fica 0,047 à frente dele em todos.
 */
export const MONITOR_VESA: Readonly<Record<MonitorModelId, MonitorVesa>> = {
  monitor_27_flat: { y: 0.2854, z: -0.03 },
  monitor_27_curved: { y: 0.2854, z: -0.03 },
  monitor_ultrawide_flat: { y: 0.284, z: -0.03 },
  monitor_ultrawide_curved: { y: 0.284, z: -0.03 },
  monitor_superwide_curved: { y: 0.2857, z: -0.03 },
};
