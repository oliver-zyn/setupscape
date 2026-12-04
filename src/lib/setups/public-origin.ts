import { AppUrlError, DEV_APP_URL, resolveAppUrl } from "@/lib/auth/app-url";

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Só nestes ambientes a falta de APP_URL cai na origem da requisição. Em
 * qualquer outro (production, staging, NODE_ENV ausente), falha fechado.
 */
const REQUEST_ORIGIN_ENVS: ReadonlySet<string | undefined> = new Set(["development", "test"]);

/** O que a origem da requisição precisa: os cabeçalhos do pedido. */
export interface RequestHeaders {
  get(name: string): string | null;
}

/**
 * Origem pública dos links do setup (`https://exemplo.com`): o link do card,
 * o "Copiar link" e a base da prévia (og:url, og:image). Vem de APP_URL, com
 * a mesma regra do link de login (`resolveAppUrl`): em produção, sem APP_URL
 * ou com ela inválida, lança AppUrlError, porque um link com o endereço
 * errado (localhost) iria parar nas redes. Sem APP_URL, só em
 * desenvolvimento e nos testes usa a origem da requisição, que tem a porta
 * certa (sem ela, DEV_APP_URL); qualquer outro NODE_ENV (staging, por
 * exemplo) lança AppUrlError, como produção.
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

/**
 * Origem de quem pediu a página, pelos cabeçalhos `host` e
 * `x-forwarded-proto`/`x-forwarded-host`. Só serve no desenvolvimento: são
 * cabeçalhos que o cliente escolhe. Valor estranho dá null.
 */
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
