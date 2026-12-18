import { AppUrlError, DEV_APP_URL, resolveAppUrl } from "@/lib/auth/app-url";

type Env = Readonly<Record<string, string | undefined>>;

/** Só nestes a falta de APP_URL cai na origem da requisição; em qualquer outro, falha fechado. */
const REQUEST_ORIGIN_ENVS: ReadonlySet<string | undefined> = new Set(["development", "test"]);

export interface RequestHeaders {
  get(name: string): string | null;
}

/**
 * Origem dos links do setup (card, "Copiar link", og:url, og:image), pela regra de `resolveAppUrl`: um link com
 * localhost iria parar nas redes. Sem APP_URL, só desenvolvimento e testes usam a origem da requisição.
 */
export function resolvePublicOrigin(env: Env, headers: RequestHeaders | null): string {
  if (env.APP_URL?.trim()) return resolveAppUrl(env);
  if (!REQUEST_ORIGIN_ENVS.has(env.NODE_ENV)) {
    throw new AppUrlError(
      `APP_URL não definida: com NODE_ENV=${env.NODE_ENV ?? "(vazio)"}, defina a URL pública do site (ex.: https://setupscape.example)`,
    );
  }
  return (headers && requestOrigin(headers)) ?? DEV_APP_URL;
}

/** Origem pelos cabeçalhos `host` e `x-forwarded-*`; só no desenvolvimento, porque o cliente os escolhe. */
function requestOrigin(headers: RequestHeaders): string | null {
  const host = firstValue(headers.get("x-forwarded-host")) ?? firstValue(headers.get("host"));
  if (host === null) return null;
  const proto = firstValue(headers.get("x-forwarded-proto")) ?? "http";
  if (proto !== "http" && proto !== "https") return null;
  try {
    const url = new URL(`${proto}://${host}`);
    // Só host e porta: nada de usuário, caminho, busca ou âncora escondidos no cabeçalho.
    const onlyHost = !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash;
    return onlyHost ? url.origin : null;
  } catch {
    return null;
  }
}

/** Primeiro valor de um cabeçalho que pode vir com vários separados por vírgula. */
function firstValue(value: string | null): string | null {
  const first = value?.split(",")[0]?.trim();
  return first ? first : null;
}
