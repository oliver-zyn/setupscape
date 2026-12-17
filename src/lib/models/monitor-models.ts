/**
 * Família de monitores do STYLE_KIT.md ("Rodada 3c: monitores curvos e
 * ultrawide"): um GLB por proporção e curvatura, todos com o mesmo desenho.
 * O catálogo escolhe o modelo pela classe da peça e calcula a escala sobre a
 * tela nominal de cada um; a cena usa as medidas para a caixa genérica, para
 * o pé no tampo e para decidir o retrato. Sem Zod: entra no navegador.
 */
export const MONITOR_MODEL_IDS = [
  "monitor_27_flat",
  "monitor_27_curved",
  "monitor_ultrawide_flat",
  "monitor_ultrawide_curved",
  "monitor_superwide_curved",
] as const;

export type MonitorModelId = (typeof MONITOR_MODEL_IDS)[number];

export interface MonitorModelSpec {
  /** Tela nominal: a escala do catálogo é a razão sobre ela. */
  diagonalIn: number;
  /** Proporção da tela nominal (largura e altura em partes ou em pixels). */
  aspect: { width: number; height: number };
  curved: boolean;
  /** 21:9 ou 32:9. */
  ultrawide: boolean;
  /** Largura (x, a corda no curvo) e altura (y) sem escala: `dimensions_m` do manifesto. */
  width: number;
  height: number;
  /** Largura da base do pé sem escala: cresce com a escala x e não gira no retrato. */
  standWidth: number;
  /** Fundo da base do pé (z): a profundidade não escala. */
  baseDepth: number;
  /**
   * Frente do painel na borda (z), relativa à origem: o ponto mais à frente
   * do `<id>_body`. No plano, a tela (0,017); no curvo, a borda vem para a
   * frente a flecha da curva. A profundidade não escala.
   */
  front: number;
  /** Fundo do modelo inteiro (z do `dimensions_m`): o da caixa genérica. */
  depth: number;
}

/** O monitor do contrato do site, que o catálogo usava para tudo antes da família. */
export const BASE_MONITOR_MODEL: MonitorModelId = "monitor_27_flat";

const SCREEN_27 = { diagonalIn: 27, aspect: { width: 16, height: 9 } } as const;
const SCREEN_34_ULTRAWIDE = { diagonalIn: 34, aspect: { width: 3440, height: 1440 } } as const;

export const MONITOR_MODELS: Readonly<Record<MonitorModelId, MonitorModelSpec>> = {
  monitor_27_flat: {
    ...SCREEN_27,
    curved: false,
    ultrawide: false,
    width: 0.615,
    height: 0.466,
    standWidth: 0.26,
    baseDepth: 0.19,
    front: 0.017,
    depth: 0.19,
  },
  monitor_27_curved: {
    ...SCREEN_27,
    curved: true,
    ultrawide: false,
    width: 0.617,
    height: 0.466,
    standWidth: 0.26,
    baseDepth: 0.19,
    front: 0.0467,
    depth: 0.19,
  },
  monitor_ultrawide_flat: {
    ...SCREEN_34_ULTRAWIDE,
    curved: false,
    ultrawide: true,
    width: 0.814,
    height: 0.463,
    standWidth: 0.3,
    baseDepth: 0.2,
    front: 0.017,
    depth: 0.2,
  },
  monitor_ultrawide_curved: {
    ...SCREEN_34_ULTRAWIDE,
    curved: true,
    ultrawide: true,
    width: 0.813,
    height: 0.463,
    standWidth: 0.3,
    baseDepth: 0.2,
    front: 0.0609,
    depth: 0.2,
  },
  monitor_superwide_curved: {
    diagonalIn: 49,
    aspect: { width: 5120, height: 1440 },
    curved: true,
    ultrawide: true,
    width: 1.159,
    height: 0.466,
    standWidth: 0.38,
    baseDepth: 0.24,
    front: 0.1929,
    depth: 0.313,
  },
};

/**
 * Raio da curva dos monitores curvos (STYLE_KIT, "Rodada 3c"), sem escala.
 * A fita é reta e encosta no meio da carcaça, o ponto mais de trás: nas
 * pontas a carcaça vem para a frente e a fita se afasta dela. A webcam ao
 * lado da barra de luz acompanha a mesma curva no topo do painel.
 */
export const MONITOR_CURVE_RADIUS: Readonly<Partial<Record<MonitorModelId, number>>> = {
  monitor_27_curved: 1.5,
  monitor_ultrawide_curved: 1.8,
  monitor_superwide_curved: 1,
};

export function isMonitorModelId(value: unknown): value is MonitorModelId {
  return typeof value === "string" && (MONITOR_MODEL_IDS as readonly string[]).includes(value);
}

/** Medidas do modelo da família; outro id (ou nenhum) não é da família. */
export function monitorModelOf(modelId: string | null | undefined): MonitorModelSpec | undefined {
  return isMonitorModelId(modelId) ? MONITOR_MODELS[modelId] : undefined;
}
