import "server-only";
import path from "node:path";
import postgres from "postgres";
import { parseTrustProxy } from "./client-ip";
import { resolveDataDir } from "./data-dir";
import { MIGRATIONS_DIR, migrate, readMigrations } from "./migrate";
import { storageConfig } from "./storage";

type Env = Readonly<Record<string, string | undefined>>;

export interface StartupLogger {
  info(message: string): void;
  warn(message: string): void;
}

export class ProxyConfigError extends Error {
  override name = "ProxyConfigError";
}

/**
 * O que o servidor confere antes de atender: em produção, se há proxy na frente; depois, `prepareStorage`. Lança se
 * a configuração não serve ou se o banco não responde; quem chama encerra o processo.
 */
export async function prepareServer(env: Env, root: string, logger: StartupLogger): Promise<void> {
  if (env.NODE_ENV === "production") checkTrustProxy(env.TRUST_PROXY, logger);
  await prepareStorage(env, root, logger);
}

/**
 * Sem dizer se há proxy na frente, o limite de links não sabe de quem é cada pedido: atrás de um proxy esquecido,
 * todos sairiam do IP dele.
 */
function checkTrustProxy(value: string | undefined, logger: StartupLogger): void {
  const hops = parseTrustProxy(value);
  if (hops === null) {
    throw new ProxyConfigError(
      "TRUST_PROXY não definida ou inválida: use 1 atrás de um proxy reverso (o número de proxies na frente) " +
        "ou 0 sem proxy",
    );
  }
  if (hops === 0) {
    logger.warn("[setupscape] TRUST_PROXY=0: sem o IP de quem salva, vale só o limite de links do site todo");
  }
}

/** Onde os setups ficam e, no Postgres, as migrações que faltam (também o `npm run db:migrate`). */
export async function prepareStorage(env: Env, root: string, logger: StartupLogger): Promise<void> {
  const config = storageConfig(env);
  if (config.kind === "file") {
    const dir = resolveDataDir(env.DATA_DIR, root);
    if (env.NODE_ENV === "production") {
      logger.warn(`[setupscape] FILE_STORE_IN_PRODUCTION=1: setups em arquivo (${dir}), só para testar o build`);
    }
    return;
  }
  const migrations = await readMigrations(path.join(root, MIGRATIONS_DIR));
  // Uma conexão só, sem o limite de tempo das consultas do site: uma migração pode demorar.
  const sql = postgres(config.url, { max: 1, connect_timeout: 10, onnotice: () => {} });
  try {
    const { applied, unknown } = await migrate(sql, migrations);
    logger.info(
      applied.length > 0
        ? `[setupscape] migrações aplicadas: ${applied.join(", ")}`
        : "[setupscape] banco em dia, nenhuma migração a aplicar",
    );
    if (unknown.length > 0) {
      logger.warn(`[setupscape] o banco tem migrações que este código não conhece: ${unknown.join(", ")}`);
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** A subida do servidor Node: `prepareServer` com o ambiente do processo; se algo não serve, encerra com o motivo. */
export async function startServer(): Promise<void> {
  try {
    await prepareServer(process.env, process.cwd(), console);
  } catch (error) {
    console.error(`[setupscape] o servidor não subiu: ${error instanceof Error ? error.message : String(error)}`);
    // Sair em vez de atender: sem banco, cada "Salvar" falharia, ou gravaria onde não devia.
    process.exit(1);
  }
}
