// Só servidor: ponto único onde rotas e server actions pegam a persistência.
// Nunca importe de um componente cliente.
import "server-only";
import path from "node:path";
import { createDevMailSender } from "../auth/dev-mail-sender";
import type { MailSender } from "../auth/mail";
import { createFileCatalogRepository } from "../catalog/file-repository";
import { CATALOG_DIR } from "../catalog/files";
import type { CatalogRepository } from "../catalog/repository";
import { createFileSetupRepository } from "../setups/file-repository";
import type { SetupRepository } from "../setups/repository";
import { resolveDataDir } from "./data-dir";

interface Adapters {
  catalog?: CatalogRepository;
  setups?: SetupRepository;
  mail?: MailSender;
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

/** Catálogo lido de data/catalog. Quando houver Postgres, escolher o adaptador aqui. */
export function getCatalogRepository(): CatalogRepository {
  const cache = adapters();
  cache.catalog ??= createFileCatalogRepository({ dir: path.join(projectRoot(), CATALOG_DIR) });
  return cache.catalog;
}

/**
 * Setups em DATA_DIR/setups.json. Quando houver credenciais, devolver aqui o
 * adaptador de Postgres (mesma interface) se a variável do banco existir.
 */
export function getSetupRepository(): SetupRepository {
  const cache = adapters();
  cache.setups ??= createFileSetupRepository({ dir: dataDir() });
  return cache.setups;
}

export class MailConfigError extends Error {
  override name = "MailConfigError";
}

/**
 * E-mail de desenvolvimento (console + DATA_DIR/mail-outbox.jsonl). Em
 * produção ele imprimiria links de login no log, então só vale com
 * DEV_MAIL_IN_PRODUCTION=1 (para testar o build localmente); sem isso, lança.
 * Quando houver um serviço de e-mail, devolver aqui o adaptador real, com a
 * chave lida do ambiente do servidor.
 */
export function getMailSender(): MailSender {
  const cache = adapters();
  if (cache.mail) return cache.mail;
  if (process.env.NODE_ENV === "production" && process.env.DEV_MAIL_IN_PRODUCTION !== "1") {
    throw new MailConfigError(
      "envio de e-mail não configurado: em produção, defina um serviço de e-mail " +
        "ou DEV_MAIL_IN_PRODUCTION=1 para testar o build localmente",
    );
  }
  cache.mail = createDevMailSender({ dir: dataDir() });
  return cache.mail;
}
