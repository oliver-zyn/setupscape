// Só servidor: usa node:fs. Importe apenas de rotas, server actions ou de
// outros módulos em src/lib/server e adaptadores em arquivo.
import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

type Task<T> = () => Promise<T>;

/**
 * Filas por arquivo guardadas no globalThis: dois adaptadores apontando para o
 * mesmo arquivo (ou o mesmo módulo recarregado pelo `next dev`) dividem a
 * mesma fila e não se atropelam. Vale só dentro de um processo.
 */
const QUEUES_KEY = Symbol.for("setupscape.fileQueues");

type QueueRegistry = Map<string, Promise<unknown>>;

function queues(): QueueRegistry {
  const holder = globalThis as typeof globalThis & { [QUEUES_KEY]?: QueueRegistry };
  holder[QUEUES_KEY] ??= new Map();
  return holder[QUEUES_KEY];
}

/**
 * Roda `task` depois de todas as tarefas já enfileiradas para o mesmo arquivo.
 * Uma tarefa que falha não trava as seguintes.
 */
export function enqueueForFile<T>(filePath: string, task: Task<T>): Promise<T> {
  const key = path.resolve(filePath);
  const registry = queues();
  // A cauda da fila nunca rejeita (veja `tail`), então basta encadear.
  const previous = registry.get(key) ?? Promise.resolve();
  const run = previous.then(task);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  registry.set(key, tail);
  void tail.then(() => {
    if (registry.get(key) === tail) registry.delete(key);
  });
  return run;
}

/** Conteúdo do arquivo em UTF-8, ou null se ele não existe. */
export async function readTextIfExists(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    if (isErrorCode(error, "ENOENT")) return null;
    throw error;
  }
}

/**
 * Grava num arquivo temporário na mesma pasta e troca pelo definitivo com
 * rename: quem lê vê o conteúdo antigo ou o novo, nunca um arquivo pela metade.
 */
export async function writeFileAtomic(filePath: string, content: string | Uint8Array): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    const handle = await open(tempPath, "wx");
    try {
      // A codificação só vale para texto; bytes vão como estão.
      await handle.writeFile(content, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
    await renameWithRetry(tempPath, filePath);
  } catch (error) {
    await unlink(tempPath).catch(() => undefined);
    throw error;
  }
}

/** Acrescenta uma linha ao fim do arquivo, criando a pasta se preciso. */
export async function appendLine(filePath: string, line: string): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const handle = await open(filePath, "a");
  try {
    await handle.appendFile(`${line}\n`, "utf8");
  } finally {
    await handle.close();
  }
}

/**
 * No Windows, Defender e indexador seguram o arquivo, às vezes por bem mais
 * que 200 ms. Espera 45 ms, 90 ms, 135 ms... entre as 10 tentativas: cerca
 * de 2 s no total antes de desistir.
 */
const RENAME_RETRY_CODES = ["EPERM", "EACCES", "EBUSY"];
export const RENAME_ATTEMPTS = 10;
const RENAME_BACKOFF_MS = 45;

export async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      const retryable = RENAME_RETRY_CODES.some((code) => isErrorCode(error, code));
      if (!retryable || attempt >= RENAME_ATTEMPTS) throw error;
      await sleep(RENAME_BACKOFF_MS * attempt);
    }
  }
}

export function isErrorCode(error: unknown, code: string): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === code;
}
