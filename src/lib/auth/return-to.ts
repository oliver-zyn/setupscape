/** Parâmetro de /entrar com o caminho para onde voltar depois do login. */
export const RETURN_TO_PARAM = "voltar";

const RETURN_TO_MAX_LENGTH = 512;
const PROBE_ORIGIN = "http://setupscape.invalid";

/**
 * Aceita só caminho relativo do próprio site (`/s/abc?x=1`), para o redirect
 * depois do login não virar um redirecionamento aberto, e devolve a forma
 * já resolvida (caminho + busca + âncora), nunca o texto cru: segmentos de
 * ponto como `/.//evil.com` ou `/%2e%2e//evil.com` resolvem para `//evil.com`,
 * e o roteador do Next redireciona pelo caminho resolvido.
 *
 * Recusa (null): vazio, sem `/` no começo, `//` (vira outro domínio) antes
 * ou depois de resolver, barra invertida (os navegadores tratam `/\` como
 * `//`), espaços e caracteres de controle (o navegador remove tab e quebra
 * de linha antes de resolver a URL), o que sair da origem, o que passar de
 * 512 caracteres (antes ou depois de resolver) e as próprias páginas de
 * /entrar (quem já entrou e abre /entrar é mandado para o retorno: seria um
 * laço). Aplicar de novo sobre o resultado devolve o mesmo resultado.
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
