// Sobe um Postgres descartável no Docker para o `npm run test:db` e o derruba no fim. Com TEST_DATABASE_URL, usa
// esse banco (cada arquivo de teste cria e apaga o próprio schema nele).
import { execFile } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import postgres from "postgres";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

const run = promisify(execFile);

/** A mesma versão do docker-compose.example.yml. */
export const TEST_POSTGRES_IMAGE = "postgres:18-alpine";
const PASSWORD = "teste";
const DATABASE = "setupscape_teste";

export default async function setup(project: TestProject): Promise<(() => Promise<void>) | undefined> {
  const given = process.env.TEST_DATABASE_URL?.trim();
  if (given) {
    project.provide("databaseUrl", given);
    return undefined;
  }
  let id: string;
  try {
    const { stdout } = await run("docker", [
      "run",
      "--detach",
      "--rm",
      "--env",
      `POSTGRES_PASSWORD=${PASSWORD}`,
      "--env",
      `POSTGRES_DB=${DATABASE}`,
      "--publish",
      "127.0.0.1::5432",
      TEST_POSTGRES_IMAGE,
    ]);
    id = stdout.trim();
  } catch (error) {
    throw new Error(
      "npm run test:db sobe um Postgres no Docker: abra o Docker ou aponte TEST_DATABASE_URL para um banco de teste",
      { cause: error },
    );
  }
  const stop = async () => {
    await run("docker", ["rm", "--force", id]).catch(() => undefined);
  };
  try {
    const { stdout } = await run("docker", ["port", id, "5432/tcp"]);
    const port = stdout.trim().split("\n")[0]?.split(":").at(-1);
    const url = `postgres://postgres:${PASSWORD}@127.0.0.1:${port}/${DATABASE}`;
    await waitForPostgres(url);
    project.provide("databaseUrl", url);
  } catch (error) {
    await stop();
    throw error;
  }
  return stop;
}

/** O contêiner aceita conexões só depois de criar o banco; até lá, tenta de novo. */
async function waitForPostgres(url: string): Promise<void> {
  const deadline = Date.now() + 60_000;
  for (;;) {
    const sql = postgres(url, { max: 1, connect_timeout: 2, onnotice: () => {} });
    try {
      await sql`select 1`;
      return;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await sleep(500);
    } finally {
      await sql.end({ timeout: 1 });
    }
  }
}
