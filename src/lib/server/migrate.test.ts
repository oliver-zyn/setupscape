import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MIGRATIONS_DIR, MigrationError, readMigrations } from "./migrate";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-migracoes-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

describe("readMigrations", () => {
  it("lê as migrações do repositório, começando pela dos setups", async () => {
    const migrations = await readMigrations(MIGRATIONS_DIR);
    expect(migrations[0]?.name).toBe("001_setups.sql");
    expect(migrations[0]?.sql).toMatch(/create table if not exists setups/);
    expect(migrations.map((migration) => migration.name)).toEqual(
      [...migrations.map((migration) => migration.name)].sort(),
    );
  });

  it("em ordem pelo número, com o checksum do conteúdo; o que não é .sql fica de fora", async () => {
    await writeFile(path.join(dir, "002_imagens.sql"), "select 2;");
    await writeFile(path.join(dir, "001_setups.sql"), "select 1;");
    await writeFile(path.join(dir, "LEIA-ME.md"), "notas");
    expect(await readMigrations(dir)).toEqual([
      { name: "001_setups.sql", sql: "select 1;", checksum: sha256("select 1;") },
      { name: "002_imagens.sql", sql: "select 2;", checksum: sha256("select 2;") },
    ]);
  });

  it("o mesmo arquivo com CRLF dá o mesmo checksum", async () => {
    await writeFile(path.join(dir, "001_setups.sql"), "select 1;\r\nselect 2;\r\n");
    const [migration] = await readMigrations(dir);
    expect(migration?.sql).toBe("select 1;\nselect 2;\n");
    expect(migration?.checksum).toBe(sha256("select 1;\nselect 2;\n"));
  });

  it.each(["1_setups.sql", "001-setups.sql", "001_Setups.sql", "001_.sql", "setups.sql"])(
    "nome fora do padrão (%s): erro, não pula",
    async (name) => {
      await writeFile(path.join(dir, name), "select 1;");
      await expect(readMigrations(dir)).rejects.toThrow(MigrationError);
    },
  );

  it("dois arquivos com o mesmo número: erro", async () => {
    await writeFile(path.join(dir, "001_setups.sql"), "select 1;");
    await writeFile(path.join(dir, "001_outra.sql"), "select 2;");
    await expect(readMigrations(dir)).rejects.toThrow(/número 001/);
  });
});
