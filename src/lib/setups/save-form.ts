/** Estados e textos do botão "Salvar e compartilhar" e do "Guardar na minha conta". */
import { MAX_SCENE_BYTES } from "./scene-size";
import { SETUP_TITLE_MAX_LENGTH, normalizeSetupTitle } from "./title";

export type SaveSetupStatus =
  | "idle"
  | "empty"
  | "too_large"
  | "invalid"
  | "title_too_long"
  | "title_invalid"
  | "failed";

export interface SaveSetupState {
  status: SaveSetupStatus;
}

export const INITIAL_SAVE_SETUP_STATE: SaveSetupState = { status: "idle" };

/** Campo do formulário com a cena em JSON. */
export const SCENE_FIELD = "cena";

/** Campo do formulário com o título opcional do setup. */
export const TITLE_FIELD = "titulo";

export type SaveTitleResult =
  | { ok: true; titulo: string | null }
  | { ok: false; status: "title_too_long" | "title_invalid" };

/**
 * O título do formulário pela regra de `normalizeSetupTitle`, com o estado
 * de erro do botão. Vale no navegador (antes de mandar) e na action.
 */
export function readSaveTitle(input: unknown): SaveTitleResult {
  const result = normalizeSetupTitle(input);
  if (result.ok) return result;
  return { ok: false, status: result.reason === "too_long" ? "title_too_long" : "title_invalid" };
}

/**
 * A cena em JSON cabe no limite de bytes (UTF-8)? Vale no navegador, antes de
 * mandar (uma cena enorme passaria do limite do corpo das actions e cairia no
 * erro da página), e no servidor, antes do JSON.parse. Cada unidade UTF-16
 * vira pelo menos um byte: texto mais comprido que o limite nem é codificado.
 */
export function fitsInSceneLimit(json: string): boolean {
  if (json.length > MAX_SCENE_BYTES) return false;
  return new TextEncoder().encode(json).byteLength <= MAX_SCENE_BYTES;
}

export const SAVE_SETUP_MESSAGES: Record<Exclude<SaveSetupStatus, "idle">, string> = {
  empty: "Escolha pelo menos uma peça antes de salvar.",
  too_large: "Este setup passou do tamanho que dá para salvar. Tire alguns itens e tente de novo.",
  invalid: "Não deu para salvar: o setup tem dados inválidos. Recarregue a página e tente de novo.",
  title_too_long: `O título pode ter até ${SETUP_TITLE_MAX_LENGTH} caracteres.`,
  title_invalid: "O título tem caracteres invisíveis ou de controle. Apague e digite de novo.",
  failed: "Não deu para salvar agora. Tente de novo em instantes.",
};

export type ClaimSetupStatus =
  | "idle"
  | "claimed"
  | "signed_out"
  | "no_secret"
  | "not_found"
  | "forbidden"
  | "refused"
  | "failed";

export interface ClaimSetupState {
  status: ClaimSetupStatus;
}

export const INITIAL_CLAIM_SETUP_STATE: ClaimSetupState = { status: "idle" };

export const CLAIM_SETUP_MESSAGES: Record<Exclude<ClaimSetupStatus, "idle">, string> = {
  claimed: "Pronto: este setup está guardado na sua conta e o link não expira mais.",
  signed_out: "Entre na sua conta para guardar este setup.",
  no_secret:
    "Este navegador não tem mais a chave deste setup. Se você já o guardou em outra aba, recarregue a página.",
  not_found: "Este setup não existe mais ou o link expirou.",
  forbidden: "Não deu para guardar: este setup já tem dono ou a chave deste navegador não confere.",
  refused: "Não deu para guardar por aqui. Recarregue a página do setup e tente de novo.",
  failed: "Não deu para guardar agora. Tente de novo em instantes.",
};
