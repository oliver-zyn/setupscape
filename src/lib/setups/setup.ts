import * as z from "zod";
import { parseScene, type ParseSceneResult, type Scene } from "../scene/schema";
import { EDIT_SECRET_HASH_PATTERN } from "./edit-secret";
import { MAX_SCENE_BYTES } from "./scene-size";
import { SLUG_PATTERN } from "./slug";
import { isNormalizedSetupTitle, normalizeSetupTitle } from "./title";

/**
 * Registro interno de um setup salvo: nunca sai do repositório (veja
 * PublicSetup). Guarda só a cena (referências a peças, nunca cópias). Datas
 * em ISO 8601 UTC. Sem dono, `expira_em` é a criação + 7 dias e
 * `segredo_hash` guarda o SHA-256 do segredo de edição (null depois de
 * assumido); com dono, os dois são null e o setup não expira. O título fica
 * no registro, fora da cena (setups antigos não têm: null).
 */
export interface SetupRecord {
  id: string;
  slug: string;
  dono_id: string | null;
  segredo_hash: string | null;
  /** Título opcional, já normalizado por `normalizeSetupTitle`. */
  titulo: string | null;
  cena: Scene;
  expira_em: string | null;
  criado_em: string;
  atualizado_em: string;
}

/** O que sai do repositório: sem id, dono nem hash do segredo. */
export interface PublicSetup {
  slug: string;
  titulo: string | null;
  cena: Scene;
  expira_em: string | null;
  criado_em: string;
  atualizado_em: string;
}

export function toPublicSetup(record: SetupRecord): PublicSetup {
  return {
    slug: record.slug,
    titulo: record.titulo,
    cena: record.cena,
    expira_em: record.expira_em,
    criado_em: record.criado_em,
    atualizado_em: record.atualizado_em,
  };
}

/** Resultado de uma alteração feita em nome de um dono. */
export type SetupMutationResult<T = PublicSetup> =
  | { ok: true; setup: T }
  | {
      ok: false;
      /**
       * not_found: não existe ou expirou. forbidden: o setup é de outro dono
       * ou o segredo de edição não confere.
       */
      reason: "not_found" | "forbidden";
    };

export { MAX_SCENE_BYTES };

/** Id do dono vindo do login (formato definido na T14): até 128 caracteres, sem espaços. */
export const OwnerIdSchema = z.string().regex(/^\S{1,128}$/u, "dono_id inválido");

export class SetupValidationError extends Error {
  override name = "SetupValidationError";
}

/**
 * Porta de entrada de toda cena que vai ser gravada: recusa JSON acima de
 * MAX_SCENE_BYTES antes de validar e depois passa por parseScene.
 */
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

export function ownerIdOrThrow(input: unknown): string {
  const result = OwnerIdSchema.safeParse(input);
  if (!result.success) throw new SetupValidationError("dono_id inválido");
  return result.data;
}

const StoredSetupSchema = z
  .strictObject({
    id: z.uuid(),
    slug: z.string().regex(SLUG_PATTERN),
    dono_id: OwnerIdSchema.nullable(),
    segredo_hash: z.string().regex(EDIT_SECRET_HASH_PATTERN).nullable(),
    // Ausente nos setups gravados antes do título: vira null.
    titulo: z
      .string()
      .refine(isNormalizedSetupTitle, "título fora do formato")
      .nullable()
      .optional()
      .transform((value) => value ?? null),
    cena: z.unknown(),
    expira_em: z.iso.datetime().nullable(),
    criado_em: z.iso.datetime(),
    atualizado_em: z.iso.datetime(),
  })
  .refine((record) => (record.dono_id === null) === (record.expira_em !== null), {
    path: ["expira_em"],
    message: "setup sem dono precisa de expira_em; com dono, expira_em é null",
  })
  .refine((record) => record.segredo_hash === null || record.dono_id === null, {
    path: ["segredo_hash"],
    message: "só setup sem dono tem segredo_hash",
  });

export type ParseStoredSetupResult =
  | { ok: true; setup: SetupRecord }
  | { ok: false; error: string };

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
