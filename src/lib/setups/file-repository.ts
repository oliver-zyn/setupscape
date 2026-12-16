// Só servidor: grava em disco com node:fs. Adaptador de desenvolvimento, para
// um único processo (next dev ou next start); em produção entra o Postgres.
import "server-only";
import { randomUUID } from "node:crypto";
import path from "node:path";
import * as z from "zod";
import {
  enqueueForFile,
  readTextIfExists,
  renameWithRetry,
  writeFileAtomic,
} from "../server/file-store";
import { generateEditSecret, hashEditSecret } from "./edit-secret";
import { claimSetup, computeExpiration, isExpired } from "./expiration";
import { normalizeListOptions, type SetupRepository } from "./repository";
import {
  ownerIdOrThrow,
  parseStoredSetup,
  sceneForStorageOrThrow,
  titleForStorageOrThrow,
  toPublicSetup,
  type SetupMutationResult,
  type SetupRecord,
} from "./setup";
import { SCENE_VERSION } from "../scene/schema";
import { generateSlug, isValidSlug } from "./slug";

export const SETUPS_FILE = "setups.json";

const SLUG_ATTEMPTS = 5;
const notFound = (): SetupMutationResult => ({ ok: false, reason: "not_found" });

export class SetupStoreError extends Error {
  override name = "SetupStoreError";
}

export interface FileSetupRepositoryOptions {
  /** Pasta já validada (veja resolveDataDir). O arquivo é `<dir>/setups.json`. */
  dir: string;
  now?: () => Date;
  logger?: Pick<Console, "warn">;
}

interface StoreState {
  setups: SetupRecord[];
  /** Registros que não passam na validação: ignorados, mas regravados como estão. */
  ignored: unknown[];
}

const StoreFileSchema = z.object({ setups: z.array(z.unknown()) });

/** BOM que editores do Windows põem no começo de arquivos UTF-8. */
const UTF8_BOM = "\uFEFF";

/**
 * Setups num JSON (`{ "setups": [...] }`), relido a cada operação. Leituras e
 * gravações passam por uma fila por arquivo dentro do processo, e cada
 * gravação troca o arquivo inteiro de uma vez (temporário + rename).
 *
 * O arquivo pode ter BOM no começo (editado à mão no Windows). Arquivo
 * corrompido não derruba o site:
 * - JSON ilegível ou sem a lista `setups`: o arquivo é renomeado para
 *   `setups.corrompido-<data>.json` (nada se perde), um aviso vai para o log e
 *   o repositório recomeça vazio.
 * - Registro inválido (campos, cena que não passa em parseScene, dono e
 *   expiração incoerentes, slug ou id repetido): fica de fora das consultas,
 *   mas é regravado como está, para o dono corrigir à mão. Um aviso vai para
 *   o log quando a contagem muda.
 * - Setup de uma versão de cena anterior (não há migração) também fica de
 *   fora, e o sem dono sai na limpeza quando expira, como os válidos.
 */
export function createFileSetupRepository(options: FileSetupRepositoryOptions): SetupRepository {
  const file = path.join(options.dir, SETUPS_FILE);
  const now = options.now ?? (() => new Date());
  const logger = options.logger ?? console;
  let warnedIgnored = 0;

  const run = <T>(task: (state: StoreState) => Promise<T>) =>
    enqueueForFile(file, async () => task(await load()));

  async function load(): Promise<StoreState> {
    const text = await readTextIfExists(file);
    if (text === null) return { setups: [], ignored: [] };
    const json = text.startsWith(UTF8_BOM) ? text.slice(UTF8_BOM.length) : text;
    const parsed = StoreFileSchema.safeParse(parseJson(json));
    if (!parsed.success) {
      await quarantine();
      return { setups: [], ignored: [] };
    }
    const state: StoreState = { setups: [], ignored: [] };
    const seen = new Set<string>();
    let firstError = "";
    for (const raw of parsed.data.setups) {
      const result = parseStoredSetup(raw);
      const duplicate =
        result.ok && (seen.has(`slug:${result.setup.slug}`) || seen.has(`id:${result.setup.id}`));
      if (result.ok && !duplicate) {
        seen.add(`slug:${result.setup.slug}`).add(`id:${result.setup.id}`);
        state.setups.push(result.setup);
      } else {
        firstError ||= result.ok ? "slug ou id repetido" : result.error;
        state.ignored.push(raw);
      }
    }
    warnIgnored(state.ignored.length, firstError);
    return state;
  }

  function warnIgnored(count: number, firstError: string) {
    if (count > 0 && count !== warnedIgnored) {
      logger.warn(
        `[setups] ${count} registro(s) inválido(s) em ${file} ficaram de fora ` +
          `e continuam no arquivo (primeiro: ${firstError})`,
      );
    }
    warnedIgnored = count;
  }

  async function quarantine() {
    const stamp = now().toISOString().replace(/[:.]/g, "-");
    const suffix = randomUUID().slice(0, 8);
    const backup = path.join(options.dir, `setups.corrompido-${stamp}-${suffix}.json`);
    try {
      await renameWithRetry(file, backup);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new SetupStoreError(`${file} está ilegível e não deu para movê-lo: ${reason}`);
    }
    logger.warn(`[setups] ${file} estava ilegível; movido para ${backup}. Recomeçando vazio.`);
  }

  async function save(state: StoreState) {
    const content = { setups: [...state.setups, ...state.ignored] };
    await writeFileAtomic(file, `${JSON.stringify(content, null, 2)}\n`);
  }

  /** Slug livre também entre os registros inválidos, que continuam no arquivo. */
  function uniqueSlug(state: StoreState): string {
    const taken = new Set(state.setups.map((setup) => setup.slug));
    for (const raw of state.ignored) {
      const slug = (raw as { slug?: unknown } | null)?.slug;
      if (typeof slug === "string") taken.add(slug);
    }
    for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt += 1) {
      const slug = generateSlug();
      if (!taken.has(slug)) return slug;
    }
    throw new SetupStoreError("não deu para sortear um slug livre");
  }

  function findIndex(state: StoreState, slug: string): number {
    return state.setups.findIndex((setup) => setup.slug === slug);
  }

  return {
    async create(input) {
      const cena = sceneForStorageOrThrow(input.cena);
      const titulo = titleForStorageOrThrow(input.titulo);
      const donoId = input.dono_id === null ? null : ownerIdOrThrow(input.dono_id);
      const segredo = donoId === null ? generateEditSecret() : null;
      return run(async (state) => {
        const created = now();
        const record: SetupRecord = {
          id: randomUUID(),
          slug: uniqueSlug(state),
          dono_id: donoId,
          segredo_hash: segredo === null ? null : hashEditSecret(segredo),
          titulo,
          cena,
          expira_em: computeExpiration(donoId, created),
          criado_em: created.toISOString(),
          atualizado_em: created.toISOString(),
        };
        state.setups.push(record);
        await save(state);
        return { setup: toPublicSetup(record), segredo };
      });
    },

    async getBySlug(slug) {
      if (!isValidSlug(slug)) return null;
      return run(async (state) => {
        const record = state.setups[findIndex(state, slug)];
        return record && !isExpired(record, now()) ? toPublicSetup(record) : null;
      });
    },

    async update(input) {
      const cena = sceneForStorageOrThrow(input.cena);
      const donoId = ownerIdOrThrow(input.dono_id);
      if (!isValidSlug(input.slug)) return notFound();
      return run<SetupMutationResult>(async (state) => {
        const index = findIndex(state, input.slug);
        const current = state.setups[index];
        const at = now();
        if (!current || isExpired(current, at)) return notFound();
        if (current.dono_id !== donoId) return { ok: false, reason: "forbidden" };
        const updated: SetupRecord = { ...current, cena, atualizado_em: at.toISOString() };
        state.setups[index] = updated;
        await save(state);
        return { ok: true, setup: toPublicSetup(updated) };
      });
    },

    async claim(input) {
      const donoId = ownerIdOrThrow(input.dono_id);
      if (!isValidSlug(input.slug)) return notFound();
      return run<SetupMutationResult>(async (state) => {
        const index = findIndex(state, input.slug);
        const current = state.setups[index];
        if (!current) return notFound();
        const result = claimSetup(current, { dono_id: donoId, segredo: input.segredo }, now());
        if (!result.ok) return result;
        if (result.setup !== current) {
          state.setups[index] = result.setup;
          await save(state);
        }
        return { ok: true, setup: toPublicSetup(result.setup) };
      });
    },

    async listByOwner(donoId, options) {
      const owner = ownerIdOrThrow(donoId);
      const { limite, offset } = normalizeListOptions(options);
      return run(async (state) => {
        // Setup com dono nunca expira (parseStoredSetup garante expira_em null).
        const owned = state.setups.filter((record) => record.dono_id === owner).sort(newestFirst);
        return {
          setups: owned.slice(offset, offset + limite).map(toPublicSetup),
          total: owned.length,
          limite,
          offset,
        };
      });
    },

    async deleteExpired(agora) {
      return run(async (state) => {
        const kept = state.setups.filter((record) => !isExpired(record, agora));
        const keptIgnored = state.ignored.filter((raw) => !isExpiredOldVersion(raw, agora));
        const removed =
          state.setups.length - kept.length + (state.ignored.length - keptIgnored.length);
        if (removed > 0) await save({ setups: kept, ignored: keptIgnored });
        return removed;
      });
    },
  };
}

/**
 * Registro de uma versão de cena anterior à atual com `expira_em` legível e
 * já vencido. Sem migração ele nunca mais abre, então expira como um setup
 * válido; os outros registros inválidos ficam para correção manual.
 */
function isExpiredOldVersion(raw: unknown, agora: Date): boolean {
  if (typeof raw !== "object" || raw === null) return false;
  const { expira_em: expiraEm, cena } = raw as { expira_em?: unknown; cena?: unknown };
  if (typeof expiraEm !== "string" || typeof cena !== "object" || cena === null) return false;
  const { versao } = cena as { versao?: unknown };
  if (typeof versao !== "number" || versao >= SCENE_VERSION) return false;
  const expiresAt = Date.parse(expiraEm);
  return !Number.isNaN(expiresAt) && agora.getTime() >= expiresAt;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function newestFirst(a: SetupRecord, b: SetupRecord): number {
  return (
    Date.parse(b.atualizado_em) - Date.parse(a.atualizado_em) ||
    Date.parse(b.criado_em) - Date.parse(a.criado_em) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}
