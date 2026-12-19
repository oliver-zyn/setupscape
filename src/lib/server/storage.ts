type Env = Readonly<Record<string, string | undefined>>;

export type StorageConfig = { kind: "postgres"; url: string } | { kind: "file" };

export class StorageConfigError extends Error {
  override name = "StorageConfigError";
}

/**
 * Onde os setups ficam: com DATABASE_URL, no Postgres; sem ela, em arquivos no DATA_DIR. Em produção, arquivo só
 * com FILE_STORE_IN_PRODUCTION=1 (o build testado na máquina): esquecer a DATABASE_URL não pode virar gravar num
 * disco que some no próximo deploy.
 */
export function storageConfig(env: Env): StorageConfig {
  const url = env.DATABASE_URL?.trim();
  if (url) {
    if (!isPostgresUrl(url)) {
      // Sem repetir o valor: ele tem a senha.
      throw new StorageConfigError("DATABASE_URL inválida: use postgres://usuario:senha@servidor:5432/banco");
    }
    return { kind: "postgres", url };
  }
  if (env.NODE_ENV === "production" && env.FILE_STORE_IN_PRODUCTION !== "1") {
    throw new StorageConfigError(
      "DATABASE_URL não definida: em produção, os setups ficam no PostgreSQL " +
        "(ex.: postgres://usuario:senha@servidor:5432/banco)",
    );
  }
  return { kind: "file" };
}

/** `postgres://usuario:senha@servidor/banco`; num soquete Unix, o servidor vem no `?host=` (como o driver lê). */
const POSTGRES_URL = /^postgres(?:ql)?:\/\/([^/?#]*)[^?#]*(?:\?([^#]*))?/;

function isPostgresUrl(value: string): boolean {
  const match = POSTGRES_URL.exec(value);
  if (!match) return false;
  const authority = match[1] ?? "";
  if (authority.slice(authority.lastIndexOf("@") + 1) !== "") return true;
  return Boolean(new URLSearchParams(match[2] ?? "").get("host"));
}
