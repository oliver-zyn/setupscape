// Um schema por teste no banco do `npm run test:db`: os arquivos rodam em paralelo sem ver as tabelas uns dos outros.
import { randomUUID } from "node:crypto";
import postgres, { type Sql } from "postgres";
import { inject } from "vitest";
import { MIGRATIONS_DIR, migrate, readMigrations } from "@/lib/server/migrate";

export interface TestSchema {
  /** A DATABASE_URL que cai neste schema. */
  url: string;
  sql: Sql;
  drop(): Promise<void>;
}

export async function createTestSchema(options: { migrate?: boolean } = {}): Promise<TestSchema> {
  const base = inject("databaseUrl");
  const schema = `teste_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
  await withAdmin(base, (admin) => admin.unsafe(`create schema ${schema}`));
  const url = new URL(base);
  url.searchParams.set("search_path", schema);
  const sql = postgres(url.toString(), { max: 5, onnotice: () => {} });
  if (options.migrate !== false) await migrate(sql, await readMigrations(MIGRATIONS_DIR));
  return {
    url: url.toString(),
    sql,
    async drop() {
      await sql.end({ timeout: 5 });
      await withAdmin(base, (admin) => admin.unsafe(`drop schema ${schema} cascade`));
    },
  };
}

async function withAdmin(url: string, task: (admin: Sql) => Promise<unknown>): Promise<void> {
  const admin = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await task(admin);
  } finally {
    await admin.end({ timeout: 5 });
  }
}
