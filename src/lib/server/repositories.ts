// Só servidor: ponto único onde rotas e server actions pegam a persistência.
// Nunca importe de um componente cliente.
import "server-only";
import path from "node:path";
import { createDevMailSender } from "../auth/dev-mail-sender";
import { createFileLoginTokenRepository } from "../auth/file-login-token-repository";
import { createFileSessionRepository } from "../auth/file-session-repository";
import { createFileUserRepository } from "../auth/file-user-repository";
import type { MailSender } from "../auth/mail";
import type { LoginTokenRepository, SessionRepository, UserRepository } from "../auth/repository";
import { createFileCatalogRepository } from "../catalog/file-repository";
import { CATALOG_DIR } from "../catalog/files";
import type { CatalogRepository } from "../catalog/repository";
import { createFileSetupImageStore } from "../setups/file-image-store";
import { createFileSetupRepository } from "../setups/file-repository";
import type { SetupRepository } from "../setups/repository";
import type { SetupImageStore } from "../setups/setup-image";
import { resolveDataDir } from "./data-dir";

interface Adapters {
  catalog?: CatalogRepository;
  setups?: SetupRepository;
  setupImages?: SetupImageStore;
  mail?: MailSender;
  users?: UserRepository;
  loginTokens?: LoginTokenRepository;
  sessions?: SessionRepository;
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
  // O build não segue este caminho (senão rastrearia o projeto inteiro): os
  // arquivos do catálogo entram por `outputFileTracingIncludes` no next.config.ts.
  const dir = path.join(/* turbopackIgnore: true */ projectRoot(), CATALOG_DIR);
  cache.catalog ??= createFileCatalogRepository({ dir });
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

/**
 * Imagens da cena para a prévia do link, em DATA_DIR/setup-images. Quando
 * houver um armazenamento de arquivos no servidor, o adaptador dele entra aqui.
 */
export function getSetupImageStore(): SetupImageStore {
  const cache = adapters();
  cache.setupImages ??= createFileSetupImageStore({ dir: dataDir() });
  return cache.setupImages;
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

/**
 * Contas em DATA_DIR/users.json. Como nos setups, o adaptador de Postgres
 * (mesma interface) entra aqui quando houver credenciais.
 */
export function getUserRepository(): UserRepository {
  const cache = adapters();
  cache.users ??= createFileUserRepository({ dir: dataDir() });
  return cache.users;
}

/** Tokens de login (só o hash) em DATA_DIR/login-tokens.json. */
export function getLoginTokenRepository(): LoginTokenRepository {
  const cache = adapters();
  cache.loginTokens ??= createFileLoginTokenRepository({ dir: dataDir() });
  return cache.loginTokens;
}

/** Sessões (só o hash do token) em DATA_DIR/sessions.json. */
export function getSessionRepository(): SessionRepository {
  const cache = adapters();
  cache.sessions ??= createFileSessionRepository({ dir: dataDir() });
  return cache.sessions;
}
