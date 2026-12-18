/**
 * Medidas dos acessórios ("Acessórios" em docs/MODELOS_3D.md), no sistema do
 * site (Y para cima, frente para +Z), relativas à origem de cada modelo e na
 * escala 1. Sem Zod: entra no navegador junto com a montagem da cena.
 */

type Triple = readonly [number, number, number];

/** Uma caixa relativa à origem do modelo. */
export interface LocalBox {
  min: Triple;
  max: Triple;
}

export const ACCESSORY_MODEL_IDS = [
  "clock_retro",
  "lamp_small",
  "speaker",
  "mic_arm",
  "webcam",
  "headset_stand",
  "gamepad",
  "figure",
  "plant_hanging",
  "plant_shelf",
  "dreamcatcher",
  "star_projector",
] as const;

export type AccessoryModelId = (typeof ACCESSORY_MODEL_IDS)[number];

/**
 * A caixa de cada acessório em volta da origem dele. A maioria tem a origem
 * no centro da base; o microfone, no meio do grampo na borda de trás do
 * tampo; a webcam, no ponto de apoio do topo do monitor; a planta pendente,
 * no centro da base do vaso, com os ramos caindo até 0,36 m abaixo dela; o
 * apanhador de sonhos, no prego, no plano da parede, com tudo pendendo abaixo.
 */
export const ACCESSORY_BOXES: Readonly<Record<AccessoryModelId, LocalBox>> = {
  clock_retro: { min: [-0.064, 0, -0.027], max: [0.064, 0.139, 0.027] },
  lamp_small: { min: [-0.07, 0, -0.07], max: [0.07, 0.18, 0.07] },
  speaker: { min: [-0.05, 0, -0.06], max: [0.05, 0.165, 0.068] },
  mic_arm: { min: [-0.036, -0.062, -0.008], max: [0.036, 0.361, 0.546] },
  webcam: { min: [-0.0425, -0.04, -0.02], max: [0.0425, 0.039, 0.023] },
  headset_stand: { min: [-0.06, 0, -0.06], max: [0.06, 0.2715, 0.06] },
  gamepad: { min: [-0.078, 0, -0.0625], max: [0.078, 0.0385, 0.0517] },
  figure: { min: [-0.0445, 0, -0.036], max: [0.0445, 0.15, 0.036] },
  plant_hanging: { min: [-0.067, -0.36, -0.054], max: [0.096, 0.112, 0.135] },
  plant_shelf: { min: [-0.039, 0, -0.039], max: [0.046, 0.13, 0.039] },
  // O quarto vestido (docs/MODELOS_3D.md, "Quarto vestido e apoio de pulso"): o apanhador pende do prego,
  // no plano da parede.
  dreamcatcher: { min: [-0.125, -0.549, 0], max: [0.125, 0.0035, 0.013] },
  star_projector: { min: [-0.055, 0, -0.055], max: [0.055, 0.113, 0.0565] },
};

/** Centro e medidas de uma caixa relativa à origem. */
export function centerAndSize({ min, max }: LocalBox): { center: Triple; size: Triple } {
  return {
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
  };
}

export function isAccessoryModelId(value: unknown): value is AccessoryModelId {
  return typeof value === "string" && (ACCESSORY_MODEL_IDS as readonly string[]).includes(value);
}

/** A caixa do acessório; outro id (ou nenhum) não é acessório. */
export function accessoryBoxOf(modelId: string | null | undefined): LocalBox | undefined {
  return isAccessoryModelId(modelId) ? ACCESSORY_BOXES[modelId] : undefined;
}

/**
 * As duas partes do `mic_arm` que contam como obstáculo, na pose fixa dele:
 * embaixo, o grampo e o começo do braço (até 0,17 m acima do tampo, a
 * 0,09 m da borda); em cima, o braço e o microfone. O que é mais baixo que
 * 0,17 m (um relógio, uma caixa de som) cabe sob o braço.
 */
export const MIC_ARM_PARTS: readonly LocalBox[] = [
  { min: [-0.036, -0.062, -0.008], max: [0.036, 0.17, 0.09] },
  { min: [-0.036, 0.17, -0.008], max: [0.036, 0.361, 0.546] },
];

/** O encaixe do headset no `headset_stand` e onde ele fica (a origem do headset vai ali, sem giro). */
export const HEADSET_STAND_SOCKET = { name: "socket_headset", position: [0, 0.0885, 0] as Triple } as const;

/**
 * O volume dos ramos da `plant_hanging` à frente da borda da prateleira,
 * em faixas de altura (y = 0 é a face de cima da prateleira): quanto mais
 * baixo, menos ramos, e eles caem para a direita (+X). Espelhada, a planta
 * cai para a esquerda.
 */
export const HANGING_FOLIAGE: readonly LocalBox[] = [
  { min: [-0.067, -0.12, 0.1], max: [0.096, 0, 0.135] },
  { min: [-0.055, -0.19, 0.1], max: [0.096, -0.12, 0.135] },
  { min: [-0.02, -0.29, 0.1], max: [0.096, -0.19, 0.135] },
  { min: [0.03, -0.36, 0.1], max: [0.096, -0.29, 0.135] },
];
