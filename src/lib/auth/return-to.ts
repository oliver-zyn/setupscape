/** Parâmetro de /entrar com o caminho para onde voltar depois do login. */
export const RETURN_TO_PARAM = "voltar";

const RETURN_TO_MAX_LENGTH = 512;
const PROBE_ORIGIN = "http://setupscape.invalid";

/**
 * Caminho relativo do próprio site, contra redirecionamento aberto, devolvido já resolvido (caminho + busca +
 * âncora): `/.//evil.com` resolve para `//evil.com`, e o Next redireciona pelo resolvido. Recusa (null) `//` antes
 * ou depois de resolver, barra invertida, espaços e controles, o que sai da origem, mais de 512 caracteres e as
 * páginas de /entrar (seria um laço). Aplicar de novo devolve o mesmo resultado.
 */
export function sanitizeReturnTo(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value.length === 0 || value.length > RETURN_TO_MAX_LENGTH) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (/[\\\s\p{Cc}]/u.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value, PROBE_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== PROBE_ORIGIN || url.pathname.startsWith("//")) return null;
  const pathname = url.pathname.toLowerCase();
  if (pathname === "/entrar" || pathname.startsWith("/entrar/")) return null;
  const resolved = `${url.pathname}${url.search}${url.hash}`;
  return resolved.length <= RETURN_TO_MAX_LENGTH ? resolved : null;
}

/** Link para /entrar que volta para `returnTo` (se for válido) depois do login. */
export function loginHref(returnTo?: string | null): string {
  const safe = sanitizeReturnTo(returnTo);
  if (safe === null) return "/entrar";
  return `/entrar?${new URLSearchParams({ [RETURN_TO_PARAM]: safe }).toString()}`;
}
