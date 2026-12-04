// Só servidor: grava em disco com node:fs. Base genérica dos adaptadores em
// arquivo (hoje: contas, tokens de login e sessões), para um único processo.
import "server-only";
import { randomUUID } from "node:crypto";
import path from "node:path";
import * as z from "zod";
import {
  enqueueForFile,
  readTextIfExists,
  renameWithRetry,
  writeFileAtomic,
} from "./file-store";

export interface ListState<T> {
  items: T[];
  /** Registros que não passam na validação: ignorados, mas regravados como estão. */
  ignored: unknown[];
}

export interface JsonListFileOptions<T> {
  /** Pasta já validada (veja resolveDataDir). */
  dir: string;
  /** Nome do arquivo, por exemplo `users.json`. */
  fileName: string;
  /** Chave da lista no JSON: `{ "<listKey>": [...] }`. */
  listKey: string;
  schema: z.ZodType<T>;
  /** Chaves que não podem se repetir entre registros (id, e-mail, hash). */
  uniqueKeys: (item: T) => string[];
  now: () => Date;
  logger: Pick<Console, "warn">;
}

export interface JsonListFile<T> {
  /** Roda `task` com o arquivo recém-lido, na fila do arquivo. */
  run<R>(task: (state: ListState<T>) => Promise<R>): Promise<R>;
  /** Regrava o arquivo inteiro de uma vez. Chame só dentro de `run`. */
  save(state: ListState<T>): Promise<void>;
}

export class JsonListFileError extends Error {
  override name = "JsonListFileError";
}

/** BOM que editores do Windows põem no começo de arquivos UTF-8. */
const UTF8_BOM = "﻿";

/**
 * Lista num JSON, relida a cada operação. Leituras e gravações passam pela
 * fila por arquivo do processo (enqueueForFile), então ler, mudar e gravar
 * dentro de um `run` é atômico; cada gravação troca o arquivo inteiro
 * (temporário + rename). Mesmo comportamento do repositório de setups:
 * JSON ilegível é renomeado para `<nome>.corrompido-<data>.json` e a lista
 * recomeça vazia; registro inválido ou repetido fica de fora, mas continua
 * no arquivo, com um aviso no log.
 */
export function createJsonListFile<T>(options: JsonListFileOptions<T>): JsonListFile<T> {
  const file = path.join(options.dir, options.fileName);
  const label = path.basename(options.fileName, ".json");
  const FileSchema = z.object({ [options.listKey]: z.array(z.unknown()) });
  let warnedIgnored = 0;

  async function load(): Promise<ListState<T>> {
    const text = await readTextIfExists(file);
    if (text === null) return { items: [], ignored: [] };
    const json = text.startsWith(UTF8_BOM) ? text.slice(UTF8_BOM.length) : text;
    const parsed = FileSchema.safeParse(parseJson(json));
    if (!parsed.success) {
      await quarantine();
      return { items: [], ignored: [] };
    }
    const state: ListState<T> = { items: [], ignored: [] };
    const seen = new Set<string>();
    for (const raw of parsed.data[options.listKey] ?? []) {
      const result = options.schema.safeParse(raw);
      const keys = result.success ? options.uniqueKeys(result.data) : [];
      if (result.success && !keys.some((key) => seen.has(key))) {
        keys.forEach((key) => seen.add(key));
        state.items.push(result.data);
      } else {
        state.ignored.push(raw);
      }
    }
    warnIgnored(state.ignored.length);
    return state;
  }

  function warnIgnored(count: number) {
    if (count > 0 && count !== warnedIgnored) {
      options.logger.warn(
        `[${label}] ${count} registro(s) inválido(s) ou repetido(s) em ${file} ` +
          "ficaram de fora e continuam no arquivo",
      );
    }
    warnedIgnored = count;
  }

  async function quarantine() {
    const stamp = options.now().toISOString().replace(/[:.]/g, "-");
    const suffix = randomUUID().slice(0, 8);
    const backup = path.join(options.dir, `${label}.corrompido-${stamp}-${suffix}.json`);
    try {
      await renameWithRetry(file, backup);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new JsonListFileError(`${file} está ilegível e não deu para movê-lo: ${reason}`);
    }
    options.logger.warn(`[${label}] ${file} estava ilegível; movido para ${backup}. Recomeçando vazio.`);
  }

  return {
    run: (task) => enqueueForFile(file, async () => task(await load())),
    async save(state) {
      const content = { [options.listKey]: [...state.items, ...state.ignored] };
      await writeFileAtomic(file, `${JSON.stringify(content, null, 2)}\n`);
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
