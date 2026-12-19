import "server-only";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Sql } from "postgres";

/** Pasta das migrações, a partir da raiz do app (no Docker, a pasta do `server.js`). */
export const MIGRATIONS_DIR = path.join("db", "migrations");

/** `001_setups.sql`: o número dá a ordem e não se repete. */
const MIGRATION_FILE = /^(\d{3})_[a-z0-9_]+\.sql$/;

export interface Migration {
  name: string;
  sql: string;
  checksum: string;
}

export class MigrationError extends Error {
  override name = "MigrationError";
}

/** As migrações da pasta, em ordem. Arquivo `.sql` fora do padrão ou número repetido é erro, não é pulado. */
export async function readMigrations(dir: string): Promise<Migration[]> {
  const names = (await readdir(dir)).filter((name) => name.endsWith(".sql")).sort();
  const numbers = new Set<string>();
  const migrations: Migration[] = [];
  for (const name of names) {
    const number = MIGRATION_FILE.exec(name)?.[1];
    if (number === undefined) throw new MigrationError(`nome de migração fora do padrão 001_nome.sql: ${name}`);
    if (numbers.has(number)) throw new MigrationError(`duas migrações com o número ${number}`);
    numbers.add(number);
    // Sem CRLF: o mesmo arquivo, salvo por outro editor, não pode parecer outra migração.
    const sql = (await readFile(path.join(dir, name), "utf8")).replace(/\r\n/g, "\n");
    migrations.push({ name, sql, checksum: createHash("sha256").update(sql).digest("hex") });
  }
  return migrations;
}

export interface MigrateResult {
  /** As que esta chamada aplicou, em ordem. */
  applied: string[];
  /** Aplicadas no banco, mas ausentes daqui: uma versão mais nova do app passou por ele (volta de versão). */
  unknown: string[];
}

/**
 * Aplica, numa transação só, as migrações que faltam. Pode rodar a cada subida: as já aplicadas ficam em
 * `setupscape_migracoes` (com o nome do projeto: o banco pode ser de outros também), e a trava faz uma segunda instância esperar a primeira. Uma migração aplicada que mudou no
 * disco é erro: o banco não bate mais com o repositório.
 */
export async function migrate(sql: Sql, migrations: readonly Migration[]): Promise<MigrateResult> {
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended('setupscape:migracoes', 0))`;
    await tx`
      create table if not exists setupscape_migracoes (
        nome        text        primary key,
        checksum    text        not null,
        aplicada_em timestamptz not null default now()
      )
    `;
    const applied = new Map<string, string>();
    for (const row of await tx<{ nome: string; checksum: string }[]>`select nome, checksum from setupscape_migracoes`) {
      applied.set(row.nome, row.checksum);
    }
    const known = new Set(migrations.map((migration) => migration.name));
    const unknown = [...applied.keys()].filter((name) => !known.has(name)).sort();
    const done: string[] = [];
    for (const migration of migrations) {
      const checksum = applied.get(migration.name);
      if (checksum !== undefined) {
        if (checksum !== migration.checksum) {
          throw new MigrationError(
            `a migração ${migration.name} mudou depois de aplicada; crie outra em vez de editá-la`,
          );
        }
        continue;
      }
      await tx.unsafe(migration.sql);
      await tx`insert into setupscape_migracoes (nome, checksum) values (${migration.name}, ${migration.checksum})`;
      done.push(migration.name);
    }
    return { applied: done, unknown };
  });
}
