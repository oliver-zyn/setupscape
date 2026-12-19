import "server-only";
import path from "node:path";
import postgres from "postgres";
import { trustedProxyHops } from "./client-ip";
import { resolveDataDir } from "./data-dir";
import { MIGRATIONS_DIR, migrate, readMigrations } from "./migrate";
import { storageConfig } from "./storage";

type Env = Readonly<Record<string, string | undefined>>;

export interface StartupLogger {
  info(message: string): void;
  warn(message: string): void;
}

/**
 * O que o servidor confere antes de atender: onde os setups ficam e, no Postgres, as migrações que faltam. Lança
 * se a configuração não serve ou se o banco não responde; quem chama encerra o processo.
 */
export async function prepareServer(env: Env, root: string, logger: StartupLogger): Promise<void> {
  const config = storageConfig(env);
  if (env.NODE_ENV === "production" && trustedProxyHops(env.TRUST_PROXY) === 0) {
    logger.warn(
      "[setupscape] TRUST_PROXY não definida: sem o IP de quem salva, o limite de links vale para todos juntos. " +
        "Atrás de um proxy reverso, use TRUST_PROXY=1.",
    );
  }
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
