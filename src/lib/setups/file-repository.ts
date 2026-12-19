// Adaptador em arquivo, para o desenvolvimento e o e2e: vale para um único processo (next dev ou next start).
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
import { SLUG_ATTEMPTS, SetupStoreError, type SetupRepository } from "./repository";
import {
  parseStoredSetup,
  sceneForStorageOrThrow,
  titleForStorageOrThrow,
  type SavedSetup,
} from "./setup";
import { generateSlug as randomSlug, isValidSlug } from "./slug";

export const SETUPS_FILE = "setups.json";

export interface FileSetupRepositoryOptions {
  /** Pasta já validada (veja resolveDataDir). O arquivo é `<dir>/setups.json`. */
  dir: string;
  now?: () => Date;
  logger?: Pick<Console, "warn">;
  generateSlug?: () => string;
}

interface StoreState {
  setups: SavedSetup[];
  /** Registros que não passam na validação: ignorados, mas regravados como estão. */
  ignored: unknown[];
}

const StoreFileSchema = z.object({ setups: z.array(z.unknown()) });

/** BOM que editores do Windows põem no começo de arquivos UTF-8. */
const UTF8_BOM = "\uFEFF";

/**
 * Setups num JSON (`{ "setups": [...] }`), relido a cada operação e gravado inteiro de uma vez. Arquivo
 * corrompido não derruba o site: JSON ilegível vira `setups.corrompido-<data>.json` e a lista recomeça vazia;
 * registro inválido ou de outra versão de cena fica de fora das consultas, mas é regravado como está.
 */
export function createFileSetupRepository(options: FileSetupRepositoryOptions): SetupRepository {
  const file = path.join(options.dir, SETUPS_FILE);
  const now = options.now ?? (() => new Date());
  const logger = options.logger ?? console;
  const generateSlug = options.generateSlug ?? randomSlug;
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
      if (result.ok && !seen.has(result.setup.slug)) {
        seen.add(result.setup.slug);
        state.setups.push(result.setup);
      } else {
        firstError ||= result.ok ? "slug repetido" : result.error;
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

  return {
    async create(input) {
      const cena = sceneForStorageOrThrow(input.cena);
      const titulo = titleForStorageOrThrow(input.titulo);
      return run(async (state) => {
        const setup: SavedSetup = { slug: uniqueSlug(state), titulo, cena, criado_em: now().toISOString() };
        state.setups.push(setup);
        await save(state);
        return setup;
      });
    },

    async getBySlug(slug) {
      if (!isValidSlug(slug)) return null;
      return run(async (state) => state.setups.find((setup) => setup.slug === slug) ?? null);
    },
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
