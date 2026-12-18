import { appUrlForMetadata } from "./app-url";

type Env = Readonly<Record<string, string | undefined>>;

export interface RequestHeaders {
  get(name: string): string | null;
}

/**
 * O POST veio de uma página deste site? Por cima da proteção do Next, que deixa passar pedido sem `Origin`, falha
 * fechado: `Sec-Fetch-Site`, quando vem, precisa ser `same-origin`; `Origin` é obrigatório e precisa ter o host do
 * pedido (como no Next) ou ser a origem de APP_URL. `Referer` não substitui `Origin`. Um POST de formulário sai
 * com `Origin: null` sob a política `no-referrer`, por isso as páginas com estas actions não a usam.
 */
export function isSameOriginRequest(headers: RequestHeaders, env: Env): boolean {
  const fetchSite = headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin") return false;
  const origin = parseOrigin(headers.get("origin"));
  if (origin === null) return false;
  const host = requestHost(headers);
  if (host !== null && origin.host === host) return true;
  return origin.origin === appUrlForMetadata(env);
}

/** `Origin` como URL só de origem (http ou https, sem caminho nem usuário), ou null. */
function parseOrigin(value: string | null): URL | null {
  if (value === null) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return url.origin === value.toLowerCase() ? url : null;
}

/** Host do pedido como o Next compara: o primeiro `x-forwarded-host` ou o `host`. */
function requestHost(headers: RequestHeaders): string | null {
  const forwarded = firstValue(headers.get("x-forwarded-host"));
  return (forwarded ?? firstValue(headers.get("host")))?.toLowerCase() ?? null;
}

function firstValue(value: string | null): string | null {
  const first = value?.split(",")[0]?.trim();
  return first ? first : null;
}
