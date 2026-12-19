/**
 * Aplica as migrações de db/migrations no banco da DATABASE_URL (a do ambiente ou, sem ela, a do .env.local). O
 * servidor faz o mesmo ao subir; este comando serve para preparar o banco antes, ou para conferir que está em dia.
 * Uso: npm run db:migrate
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { prepareStorage } from "../src/lib/server/startup";
import { PROJECT_ROOT } from "./paths";

async function main(): Promise<void> {
  const envFile = path.join(PROJECT_ROOT, ".env.local");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("defina DATABASE_URL (postgres://usuario:senha@servidor:5432/banco)");
  }
  await prepareStorage(process.env, PROJECT_ROOT, console);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
