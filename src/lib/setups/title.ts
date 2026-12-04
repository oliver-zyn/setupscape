/** Maior título de setup, em caracteres (pontos de código, um emoji simples conta 1). */
export const SETUP_TITLE_MAX_LENGTH = 60;

/**
 * Caracteres que não podem ficar no título: de controle (C0, C1, DEL),
 * metades soltas de pares UTF-16 e os controles de direção do texto, que
 * invertem a leitura do resto da linha. Tab e quebra de linha nem chegam
 * aqui: viram espaço antes.
 */
const FORBIDDEN_CHAR = /[\p{Cc}\p{Cs}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;

/**
 * Caracteres que não aparecem sozinhos: espaço de largura zero, junções
 * (o ZWJ liga as partes de um emoji), hífen opcional e seletores de
 * variação. Valem dentro do título, mas um título só com eles fica vazio
 * na tela.
 */
const INVISIBLE_CHARS = /[\u00AD\u200B-\u200D\u2060\uFE0E\uFE0F]/gu;

export type SetupTitleResult =
  /** `titulo` null: sem título (campo ausente ou só com espaços). */
  | { ok: true; titulo: string | null }
  | { ok: false; reason: "too_long" | "invalid_chars" };

/**
 * Título opcional do setup, do formulário ou do armazenamento: espaços nas
 * pontas saem e espaços repetidos (inclusive tab e quebra de linha) viram um
 * só. Vazio é "sem título". Recusa o que não é texto, o que passa de
 * SETUP_TITLE_MAX_LENGTH, caracteres de controle e título que fica vazio na
 * tela (só caracteres invisíveis, como o espaço de largura zero). Vale no
 * navegador e no servidor, com a mesma regra.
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
