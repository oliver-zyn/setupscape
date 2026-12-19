// Ponto único onde rotas e server actions pegam a persistência.
import "server-only";
import { createFileSetupImageStore } from "../setups/file-image-store";
import { createFileSetupRepository } from "../setups/file-repository";
import { createPostgresSetupImageStore } from "../setups/postgres-image-store";
import { createPostgresSetupRepository } from "../setups/postgres-repository";
import type { SetupRepository } from "../setups/repository";
import type { SetupImageStore } from "../setups/setup-image";
import { resolveDataDir } from "./data-dir";
import { getSql } from "./db";
import { storageConfig } from "./storage";

interface Adapters {
  setups?: SetupRepository;
  setupImages?: SetupImageStore;
}

/** No globalThis para o `next dev` não criar outro cache a cada recarga. */
const ADAPTERS_KEY = Symbol.for("setupscape.adapters");

function adapters(): Adapters {
  const holder = globalThis as typeof globalThis & { [ADAPTERS_KEY]?: Adapters };
  holder[ADAPTERS_KEY] ??= {};
  return holder[ADAPTERS_KEY];
}

/** Raiz do projeto: o Next roda com o diretório atual na pasta do projeto. */
function projectRoot(): string {
  return process.cwd();
}

function dataDir(): string {
  return resolveDataDir(process.env.DATA_DIR, projectRoot());
}

/** Setups no Postgres (com DATABASE_URL) ou em DATA_DIR/setups.json (veja `storageConfig`). */
export function getSetupRepository(): SetupRepository {
  const cache = adapters();
  if (cache.setups) return cache.setups;
  const config = storageConfig(process.env);
  cache.setups =
    config.kind === "postgres"
      ? createPostgresSetupRepository({ sql: getSql(config.url) })
      : createFileSetupRepository({ dir: dataDir() });
  return cache.setups;
}

/** Imagens da prévia do link no Postgres ou em DATA_DIR/setup-images, junto dos setups. */
export function getSetupImageStore(): SetupImageStore {
  const cache = adapters();
  if (cache.setupImages) return cache.setupImages;
  const config = storageConfig(process.env);
  cache.setupImages =
    config.kind === "postgres"
      ? createPostgresSetupImageStore({ sql: getSql(config.url) })
      : createFileSetupImageStore({ dir: dataDir() });
  return cache.setupImages;
}
