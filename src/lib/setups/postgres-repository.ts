import "server-only";
import type postgres from "postgres";
import type { Sql } from "postgres";
import { SLUG_ATTEMPTS, SetupStoreError, type SetupRepository } from "./repository";
import { parseStoredSetup, sceneForStorageOrThrow, titleForStorageOrThrow } from "./setup";
import { generateSlug as randomSlug, isValidSlug } from "./slug";

export interface PostgresSetupRepositoryOptions {
  /** As tabelas já existem (veja `migrate`). */
  sql: Sql;
  logger?: Pick<Console, "warn">;
  generateSlug?: () => string;
}

interface SetupRow {
  slug: string;
  titulo: string | null;
  cena: unknown;
  criado_em: Date;
}

/** Setups na tabela `setups`; a cena vai em `jsonb`, e a data da criação é a do banco. */
export function createPostgresSetupRepository(options: PostgresSetupRepositoryOptions): SetupRepository {
  const { sql } = options;
  const logger = options.logger ?? console;
  const generateSlug = options.generateSlug ?? randomSlug;

  return {
    async create(input) {
      const cena = sceneForStorageOrThrow(input.cena);
      const titulo = titleForStorageOrThrow(input.titulo);
      // A cena validada é JSON puro; o driver a serializa (passar o texto pronto o gravaria como string JSON).
      const json = sql.json(cena as unknown as postgres.JSONValue);
      for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt += 1) {
        const [row] = await sql<Pick<SetupRow, "slug" | "criado_em">[]>`
          insert into setups (slug, titulo, cena)
          values (${generateSlug()}, ${titulo}, ${json})
          on conflict (slug) do nothing
          returning slug, criado_em
        `;
        if (row) return { slug: row.slug, titulo, cena, criado_em: row.criado_em.toISOString() };
      }
      throw new SetupStoreError("não deu para sortear um slug livre");
    },

    async getBySlug(slug) {
      if (!isValidSlug(slug)) return null;
      const [row] = await sql<SetupRow[]>`
        select slug, titulo, cena, criado_em from setups where slug = ${slug}
      `;
      if (!row) return null;
      const result = parseStoredSetup({ ...row, criado_em: row.criado_em.toISOString() });
      if (result.ok) return result.setup;
      // Cena de outra versão do schema cai aqui: o link vira "não encontrado", e o registro fica no banco.
      logger.warn(`[setups] o setup ${slug} no banco não abre (${result.error})`);
      return null;
    },
  };
}
