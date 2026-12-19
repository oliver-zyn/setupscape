import { MAX_SCENE_BYTES } from "./scene-size";
import { SETUP_TITLE_MAX_LENGTH, normalizeSetupTitle } from "./title";

export type SaveSetupStatus =
  | "idle"
  | "empty"
  | "too_large"
  | "invalid"
  | "title_too_long"
  | "title_invalid"
  | "rate_limited"
  | "failed";

export interface SaveSetupState {
  status: SaveSetupStatus;
  /** Só com `rate_limited`: em quantos segundos dá para salvar de novo. */
  retryAfterSeconds?: number;
}

export const INITIAL_SAVE_SETUP_STATE: SaveSetupState = { status: "idle" };

export const SCENE_FIELD = "cena";

export const TITLE_FIELD = "titulo";

export type SaveTitleResult =
  | { ok: true; titulo: string | null }
  | { ok: false; status: "title_too_long" | "title_invalid" };

/** O título pela regra de `normalizeSetupTitle`, com o erro do botão; no navegador e na action. */
export function readSaveTitle(input: unknown): SaveTitleResult {
  const result = normalizeSetupTitle(input);
  if (result.ok) return result;
  return { ok: false, status: result.reason === "too_long" ? "title_too_long" : "title_invalid" };
}

/**
 * A cena em JSON cabe no limite em bytes UTF-8? No navegador evita passar do limite do corpo das actions; no
 * servidor vem antes do JSON.parse. Texto mais longo que o limite nem é codificado.
 */
export function fitsInSceneLimit(json: string): boolean {
  if (json.length > MAX_SCENE_BYTES) return false;
  return new TextEncoder().encode(json).byteLength <= MAX_SCENE_BYTES;
}

const SAVE_SETUP_MESSAGES: Record<Exclude<SaveSetupStatus, "idle" | "rate_limited">, string> = {
  empty: "Escolha pelo menos uma peça antes de salvar.",
  too_large: "Este setup passou do tamanho que dá para salvar. Tire alguns itens e tente de novo.",
  invalid: "Não deu para salvar: o setup tem dados inválidos. Recarregue a página e tente de novo.",
  title_too_long: `O título pode ter até ${SETUP_TITLE_MAX_LENGTH} caracteres.`,
  title_invalid: "O título tem caracteres invisíveis ou de controle. Apague e digite de novo.",
  failed: "Não deu para salvar agora. Tente de novo em instantes.",
};

/** A mensagem do botão para o estado; vazia em `idle`. */
export function saveSetupMessage(state: SaveSetupState): string {
  if (state.status === "idle") return "";
  if (state.status === "rate_limited") {
    return `Você criou muitos links em pouco tempo. Tente de novo ${waitLabel(state.retryAfterSeconds)}.`;
  }
  return SAVE_SETUP_MESSAGES[state.status];
}

/** "em 1 minuto", "em 12 minutos", "em 3 horas": arredondado para cima, para não prometer antes da hora. */
export function waitLabel(seconds: number | undefined): string {
  const minutes = Math.max(1, Math.ceil((seconds ?? 60) / 60));
  if (minutes < 60) return minutes === 1 ? "em 1 minuto" : `em ${minutes} minutos`;
  const hours = Math.ceil(minutes / 60);
  return hours === 1 ? "em 1 hora" : `em ${hours} horas`;
}
