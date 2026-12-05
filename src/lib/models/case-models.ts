/**
 * Família de gabinetes do STYLE_KIT.md ("Rodada 3c: gabinetes por tipo"): um
 * GLB por tipo, todos com o mesmo contrato do `pc_case_mid` (origem no centro
 * da base, lateral de vidro em -X, `socket_gpu` na parede de trás). O
 * catálogo escolhe o modelo pelo tipo da peça; a cena usa as medidas para a
 * caixa genérica e a GPU máxima para a GPU não atravessar a frente. Sem Zod:
 * entra no navegador.
 */
export const CASE_MODEL_IDS = [
  "pc_case_mid",
  "case_mid_mesh",
  "case_mid_glass",
  "case_panoramic",
  "case_compact",
  "case_mini",
  "case_full",
] as const;

export type CaseModelId = (typeof CASE_MODEL_IDS)[number];

export interface CaseModelSpec {
  /** Largura (x), altura (y) e profundidade (z) sem escala: `dimensions_m` do manifesto. */
  width: number;
  height: number;
  depth: number;
  /**
   * Comprimento máximo da GPU sem escala, da parede de trás à da frente por
   * dentro: a GPU mais comprida que isso atravessaria a frente.
   */
  maxGpuLength: number;
}

/** O gabinete do contrato do site, o das torres médias sem tipo de frente. */
export const BASE_CASE_MODEL: CaseModelId = "pc_case_mid";

export const CASE_MODELS: Readonly<Record<CaseModelId, CaseModelSpec>> = {
  pc_case_mid: { width: 0.21, height: 0.45, depth: 0.45, maxGpuLength: 0.4 },
  case_mid_mesh: { width: 0.21, height: 0.46, depth: 0.45, maxGpuLength: 0.39 },
  case_mid_glass: { width: 0.22, height: 0.47, depth: 0.45, maxGpuLength: 0.37 },
  case_panoramic: { width: 0.28, height: 0.45, depth: 0.43, maxGpuLength: 0.4 },
  case_compact: { width: 0.18, height: 0.3, depth: 0.36, maxGpuLength: 0.31 },
  case_mini: { width: 0.2, height: 0.4, depth: 0.4, maxGpuLength: 0.35 },
  case_full: { width: 0.24, height: 0.58, depth: 0.5, maxGpuLength: 0.42 },
};

function isCaseModelId(value: unknown): value is CaseModelId {
  return typeof value === "string" && (CASE_MODEL_IDS as readonly string[]).includes(value);
}

/** Medidas do modelo da família; outro id (ou nenhum) não é da família. */
export function caseModelOf(modelId: string | null | undefined): CaseModelSpec | undefined {
  return isCaseModelId(modelId) ? CASE_MODELS[modelId] : undefined;
}
