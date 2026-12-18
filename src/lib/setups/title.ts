/** Maior título de setup, em caracteres (pontos de código, um emoji simples conta 1). */
export const SETUP_TITLE_MAX_LENGTH = 60;

/** Controles (C0, C1, DEL), metades soltas de UTF-16 e os controles de direção, que invertem o resto da linha. */
const FORBIDDEN_CHAR = /[\p{Cc}\p{Cs}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;

/**
 * Caracteres que não aparecem sozinhos (largura zero, junções, hífen opcional, seletores de variação): valem no
 * título, mas um título só com eles fica vazio na tela.
 */
const INVISIBLE_CHARS = /[\u00AD\u200B-\u200D\u2060\uFE0E\uFE0F]/gu;

export type SetupTitleResult =
  /** `titulo` null: sem título (campo ausente ou só com espaços). */
  | { ok: true; titulo: string | null }
  | { ok: false; reason: "too_long" | "invalid_chars" };

/**
 * Título opcional, do formulário ou do armazenamento: apara e junta espaços; vazio é "sem título". Recusa o que
 * não é texto, passa de SETUP_TITLE_MAX_LENGTH, tem caracteres de controle ou fica vazio na tela.
 */
export function normalizeSetupTitle(input: unknown): SetupTitleResult {
  if (input === null || input === undefined) return { ok: true, titulo: null };
  if (typeof input !== "string") return { ok: false, reason: "invalid_chars" };
  const clean = input.replace(/\s+/gu, " ").trim();
  if (clean === "") return { ok: true, titulo: null };
  if (FORBIDDEN_CHAR.test(clean)) return { ok: false, reason: "invalid_chars" };
  if (clean.replace(INVISIBLE_CHARS, "").trim() === "") return { ok: false, reason: "invalid_chars" };
  if (Array.from(clean).length > SETUP_TITLE_MAX_LENGTH) return { ok: false, reason: "too_long" };
  return { ok: true, titulo: clean };
}

/** Um título já normalizado: o que `normalizeSetupTitle` devolveria igual. */
export function isNormalizedSetupTitle(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const result = normalizeSetupTitle(value);
  return result.ok && result.titulo === value;
}
