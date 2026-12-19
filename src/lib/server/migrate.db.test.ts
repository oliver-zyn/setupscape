import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestSchema, type TestSchema } from "@/test/postgres";
import { MIGRATIONS_DIR, MigrationError, migrate, readMigrations, type Migration } from "./migrate";
import { prepareServer } from "./startup";

let db: TestSchema;

beforeEach(async () => {
  db = await createTestSchema({ migrate: false });
});

afterEach(async () => {
  await db.drop();
});

const migration = (name: string, sql: string): Migration => ({ name, sql, checksum: `checksum-de-${sql}` });

async function tables(): Promise<string[]> {
  const rows = await db.sql<{ table_name: string }[]>`
    select table_name from information_schema.tables where table_schema = current_schema()
  `;
  return rows.map((row) => row.table_name).sort();
}

describe("migrate", () => {
  it("aplica as migrações do repositório num banco vazio e, na segunda vez, nada", async () => {
    const migrations = await readMigrations(MIGRATIONS_DIR);
    expect(await migrate(db.sql, migrations)).toEqual({ applied: ["001_setups.sql"], unknown: [] });
    expect(await tables()).toEqual(["setup_imagens", "setups", "setupscape_migracoes"]);
    expect(await migrate(db.sql, migrations)).toEqual({ applied: [], unknown: [] });
    const rows = await db.sql<{ nome: string; checksum: string }[]>`select nome, checksum from setupscape_migracoes`;
    expect(rows).toEqual([{ nome: "001_setups.sql", checksum: migrations[0]?.checksum }]);
  });

  it("o SQL de cada migração roda de novo sem erro (create if not exists)", async () => {
    const migrations = await readMigrations(MIGRATIONS_DIR);
    await migrate(db.sql, migrations);
    for (const { sql } of migrations) await db.sql.unsafe(sql);
  });

  it("só aplica as que faltam, em ordem", async () => {
    await migrate(db.sql, [migration("001_a.sql", "create table a (id int)")]);
    const result = await migrate(db.sql, [
      migration("001_a.sql", "create table a (id int)"),
      migration("002_b.sql", "create table b (id int)"),
      migration("003_c.sql", "alter table b add column nome text"),
    ]);
    expect(result).toEqual({ applied: ["002_b.sql", "003_c.sql"], unknown: [] });
  });

  it("uma migração que falha desfaz todas as da mesma subida", async () => {
    const run = migrate(db.sql, [
      migration("001_a.sql", "create table a (id int)"),
      migration("002_quebrada.sql", "create table nao sql"),
    ]);
    await expect(run).rejects.toThrow();
    expect(await tables()).toEqual([]);
  });

  it("migração aplicada que mudou no disco: erro, sem aplicar mais nada", async () => {
    await migrate(db.sql, [migration("001_a.sql", "create table a (id int)")]);
    const run = migrate(db.sql, [
      migration("001_a.sql", "create table a (id bigint)"),
      migration("002_b.sql", "create table b (id int)"),
    ]);
    await expect(run).rejects.toThrow(MigrationError);
    expect(await tables()).toEqual(["a", "setupscape_migracoes"]);
  });

  it("migração no banco que o código não conhece (versão anterior do app): avisa e segue", async () => {
    await migrate(db.sql, [migration("001_a.sql", "create table a (id int)"), migration("002_b.sql", "select 1")]);
    expect(await migrate(db.sql, [migration("001_a.sql", "create table a (id int)")])).toEqual({
      applied: [],
      unknown: ["002_b.sql"],
    });
  });

  it("o schema_migrations de outra ferramenta no mesmo banco fica como está", async () => {
    await db.sql`create table schema_migrations (version bigint primary key)`;
    await db.sql`insert into schema_migrations values (20240101)`;
    expect(await migrate(db.sql, await readMigrations(MIGRATIONS_DIR))).toEqual({
      applied: ["001_setups.sql"],
      unknown: [],
    });
    expect(await db.sql`select version from schema_migrations`).toEqual([{ version: "20240101" }]);
  });

  it("duas instâncias subindo juntas: a trava faz uma esperar, e cada migração roda uma vez", async () => {
    const migrations = await readMigrations(MIGRATIONS_DIR);
    const results = await Promise.all([migrate(db.sql, migrations), migrate(db.sql, migrations)]);
    expect(results.map((result) => result.applied).flat()).toEqual(["001_setups.sql"]);
  });
});

describe("prepareServer com DATABASE_URL", () => {
  it("aplica as migrações na subida, e na seguinte diz que o banco está em dia", async () => {
    const log = { info: vi.fn(), warn: vi.fn() };
    const env = { NODE_ENV: "production", DATABASE_URL: db.url, TRUST_PROXY: "1" };
    await prepareServer(env, process.cwd(), log);
    expect(log.info).toHaveBeenCalledWith("[setupscape] migrações aplicadas: 001_setups.sql");
    expect(await tables()).toEqual(["setup_imagens", "setups", "setupscape_migracoes"]);
    await prepareServer(env, process.cwd(), log);
    expect(log.info).toHaveBeenLastCalledWith("[setupscape] banco em dia, nenhuma migração a aplicar");
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("banco que não responde: não sobe", async () => {
    const env = { DATABASE_URL: "postgres://ninguem:senha@127.0.0.1:9/nada" };
    await expect(prepareServer(env, process.cwd(), { info: vi.fn(), warn: vi.fn() })).rejects.toThrow();
  });
});
