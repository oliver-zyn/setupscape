import * as z from "zod";
import { parseScene, type ParseSceneResult, type Scene } from "../scene/schema";
import { MAX_SCENE_BYTES } from "./scene-size";
import { SLUG_PATTERN } from "./slug";
import { isNormalizedSetupTitle, normalizeSetupTitle } from "./title";

/** Um setup salvo: o link `/s/<slug>` é permanente e o setup não muda depois de criado. */
export interface SavedSetup {
  slug: string;
  /** Título opcional, já normalizado por `normalizeSetupTitle`. */
  titulo: string | null;
  cena: Scene;
  /** ISO 8601 em UTC. */
  criado_em: string;
}

export { MAX_SCENE_BYTES };

export class SetupValidationError extends Error {
  override name = "SetupValidationError";
}

/** Porta de entrada de toda cena gravada: recusa JSON acima de MAX_SCENE_BYTES antes de passar por parseScene. */
export function validateSceneForStorage(input: unknown): ParseSceneResult {
  let json: string | undefined;
  try {
    json = JSON.stringify(input);
  } catch {
    return { ok: false, error: "a cena não pode ser convertida em JSON" };
  }
  const bytes = json === undefined ? 0 : new TextEncoder().encode(json).byteLength;
  if (bytes > MAX_SCENE_BYTES) {
    return {
      ok: false,
      error: `a cena tem ${bytes} bytes; o máximo é ${MAX_SCENE_BYTES}`,
    };
  }
  return parseScene(input);
}

/** Valida a cena e lança SetupValidationError se ela não puder ser gravada. */
export function sceneForStorageOrThrow(input: unknown): Scene {
  const result = validateSceneForStorage(input);
  if (!result.ok) throw new SetupValidationError(`cena inválida: ${result.error}`);
  return result.scene;
}

/** Normaliza o título (veja `normalizeSetupTitle`) e lança se ele não puder ser gravado. */
export function titleForStorageOrThrow(input: unknown): string | null {
  const result = normalizeSetupTitle(input);
  if (!result.ok) throw new SetupValidationError(`título inválido: ${result.reason}`);
  return result.titulo;
}

/** Sem `strictObject`: um campo desconhecido no registro fica de fora, e o setup ainda abre. */
const StoredSetupSchema = z.object({
  slug: z.string().regex(SLUG_PATTERN),
  // Ausente nos setups gravados antes do título: vira null.
  titulo: z
    .string()
    .refine(isNormalizedSetupTitle, "título fora do formato")
    .nullable()
    .optional()
    .transform((value) => value ?? null),
  cena: z.unknown(),
  criado_em: z.iso.datetime(),
});

export type ParseStoredSetupResult = { ok: true; setup: SavedSetup } | { ok: false; error: string };

/** Valida um registro lido do armazenamento, inclusive a cena (parseScene). */
export function parseStoredSetup(input: unknown): ParseStoredSetupResult {
  const record = StoredSetupSchema.safeParse(input);
  if (!record.success) {
    const issue = record.error.issues[0];
    return { ok: false, error: `${issue?.path.join(".")}: ${issue?.message}` };
  }
  const scene = parseScene(record.data.cena);
  if (!scene.ok) return { ok: false, error: `cena: ${scene.error}` };
  return { ok: true, setup: { ...record.data, cena: scene.scene } };
}
