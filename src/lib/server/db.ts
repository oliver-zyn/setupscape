import "server-only";
import postgres, { type Sql } from "postgres";

export type { Sql };

/** Conexões com o banco: poucas, porque o Postgres é dividido com outros projetos na mesma máquina. */
export function createSql(url: string): Sql {
  return postgres(url, {
    max: 5,
    idle_timeout: 30,
    connect_timeout: 10,
    // Um pedido nunca fica preso esperando o banco: falha e o site mostra o erro de sempre.
    queue_timeout: 10,
    query_timeout: 15,
    onnotice: () => {},
    connection: { application_name: "setupscape" },
  });
}

/** No globalThis para o `next dev` não abrir outro grupo de conexões a cada recarga. */
const SQL_KEY = Symbol.for("setupscape.sql");

export function getSql(url: string): Sql {
  const holder = globalThis as typeof globalThis & { [SQL_KEY]?: { url: string; sql: Sql } };
  const cached = holder[SQL_KEY];
  if (cached?.url === url) return cached.sql;
  const sql = createSql(url);
  holder[SQL_KEY] = { url, sql };
  return sql;
}
