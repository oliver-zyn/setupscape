import { timingSafeEqual } from "node:crypto";
import { cookieDeletion, cookieName, type CookieDeletion, type CookieEnv } from "./cookie-name";
import { LOGIN_TOKEN_TTL_MS } from "./repository";
import { TOKEN_HASH_PATTERN, generateToken, hashToken, isTokenFormat } from "./token";

/**
 * Nome base do cookie com a chave (32 bytes em base64url) do navegador que pediu o link; o token guarda o SHA-256
 * dela. Só esse navegador recebe a oferta de guardar o setup na conta: um link pedido em outro só entra.
 */
export const LOGIN_BROWSER_COOKIE = "setupscape_pedido_login";

export function loginBrowserCookieName(env: CookieEnv): string {
  return cookieName(LOGIN_BROWSER_COOKIE, env);
}

export function loginBrowserCookieDeletion(env: CookieEnv): CookieDeletion {
  return cookieDeletion(LOGIN_BROWSER_COOKIE, env);
}

export interface LoginBrowserCookieJar {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options: LoginBrowserCookieOptions): void;
  delete(cookie: CookieDeletion): void;
}

export interface LoginBrowserCookieOptions {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  expires: Date;
}

/** httpOnly, SameSite=Lax, Secure em produção, 15 minutos (a vida do link); Path=/ e sem Domain pelo `__Host-`. */
export function loginBrowserCookieOptions(
  requestedAt: Date,
  nodeEnv: string | undefined,
): LoginBrowserCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: nodeEnv === "production",
    path: "/",
    expires: new Date(requestedAt.getTime() + LOGIN_TOKEN_TTL_MS),
  };
}

export function readLoginBrowserKey(
  jar: Pick<LoginBrowserCookieJar, "get">,
  env: CookieEnv,
): string | null {
  const value = jar.get(loginBrowserCookieName(env))?.value;
  return isTokenFormat(value) ? value : null;
}

/** A chave já no cookie (os links pedidos antes, ainda válidos, continuam valendo) ou uma nova. */
export function loginBrowserKeyFor(jar: Pick<LoginBrowserCookieJar, "get">, env: CookieEnv): string {
  return readLoginBrowserKey(jar, env) ?? generateToken();
}

/** A chave confere com o hash do token? Comparação em tempo constante; nunca lança. */
export function isSameLoginBrowser(key: string | null, storedHash: string | null): boolean {
  if (key === null || !isTokenFormat(key)) return false;
  if (storedHash === null || !TOKEN_HASH_PATTERN.test(storedHash)) return false;
  return timingSafeEqual(Buffer.from(hashToken(key), "hex"), Buffer.from(storedHash, "hex"));
}
