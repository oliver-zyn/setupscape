import "server-only";
import type { Sql } from "postgres";
import type { SetupImageStore } from "./setup-image";
import { isValidSlug } from "./slug";

export interface PostgresSetupImageStoreOptions {
  /** As tabelas já existem (veja `migrate`). */
  sql: Sql;
}

/** Imagens na tabela `setup_imagens` (`bytea`), no mesmo banco dos setups: um backup só cobre tudo. */
export function createPostgresSetupImageStore(options: PostgresSetupImageStoreOptions): SetupImageStore {
  const { sql } = options;

  return {
    async save(slug, image) {
      if (!isValidSlug(slug)) throw new Error(`slug inválido para a imagem: ${String(slug)}`);
      await sql`
        insert into setup_imagens (slug, jpeg) values (${slug}, ${Buffer.from(image)})
        on conflict (slug) do update set jpeg = excluded.jpeg, criado_em = now()
      `;
    },

    async get(slug) {
      if (!isValidSlug(slug)) return null;
      const [row] = await sql<{ jpeg: Uint8Array }[]>`select jpeg from setup_imagens where slug = ${slug}`;
      return row ? new Uint8Array(row.jpeg) : null;
    },
  };
}
