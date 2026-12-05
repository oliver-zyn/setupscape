import { appUrlForMetadata } from "./app-url";

type Env = Readonly<Record<string, string | undefined>>;

/** Os cabeçalhos do pedido que a checagem lê (o mesmo `get` de `headers()` do Next). */
export interface RequestHeaders {
  get(name: string): string | null;
}

/**
 * O POST veio de uma página deste site? Vale para as actions que pedem o link
 * de login, abrem sessão ou dão dono a um setup, por cima da proteção do
 * Next, que compara `Origin` com o host mas deixa passar pedido sem `Origin`.
 * Aqui, falha fechado:
 *
 * - `Sec-Fetch-Site`, quando vem, precisa ser `same-origin` (`same-site` não
 *   serve: outro subdomínio não é este site);
 * - `Origin` é obrigatório e precisa ter o host do pedido (`x-forwarded-host`
 *   ou `host`, como no Next) ou ser a origem de APP_URL (no desenvolvimento
 *   sem ela, a mesma origem padrão dos links do site).
 *
 * Sem `Origin`, com `Origin: null` ou com qualquer valor estranho: recusa.
 * O `Referer` não substitui o `Origin`, nem quando aponta para o site: todo
 * navegador atual manda `Origin` num POST, então a falta dele já é suspeita.
 * Os navegadores atuais mandam `Origin` no `fetch` das actions e no POST de
 * formulário, mas um POST de formulário sai com `Origin: null` quando a
 * página usa a política de referrer `no-referrer` (por isso as páginas com
 * estas actions não a usam), e clientes antigos ou fora do navegador podem
 * nem mandar o cabeçalho: nesses casos a action recusa. Um site de fora não
 * consegue escolher esses cabeçalhos no navegador de quem visita.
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
