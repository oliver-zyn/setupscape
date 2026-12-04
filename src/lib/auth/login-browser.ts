import { timingSafeEqual } from "node:crypto";
import { LOGIN_TOKEN_TTL_MS } from "./repository";
import { TOKEN_HASH_PATTERN, generateToken, hashToken, isTokenFormat } from "./token";

/**
 * Cookie com a chave do navegador que pediu o link de login: 32 bytes
 * aleatórios em base64url. O token do link guarda só o SHA-256 dela
 * (`navegador_hash`). Na confirmação, a pergunta "Guardar este setup na
 * conta…?" e o guardar só valem se este navegador tiver a chave do pedido:
 * um link pedido em outro navegador (por outra pessoa, por exemplo) só entra.
 */
export const LOGIN_BROWSER_COOKIE = "setupscape_pedido_login";

/** O pedaço de `cookies()` que estas funções usam (o mesmo do Next). */
export interface LoginBrowserCookieJar {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options: LoginBrowserCookieOptions): void;
  delete(name: string): void;
}

export interface LoginBrowserCookieOptions {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  expires: Date;
}

/**
 * httpOnly, SameSite=Lax, Secure em produção e a mesma vida do link (15
 * minutos a partir do pedido). Caminho /: o pedido pode sair de qualquer
 * página, e a confirmação fica em /entrar/confirmar.
 */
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

/** Chave guardada neste navegador, ou null (ausente ou fora do formato). */
export function readLoginBrowserKey(jar: Pick<LoginBrowserCookieJar, "get">): string | null {
  const value = jar.get(LOGIN_BROWSER_COOKIE)?.value;
  return isTokenFormat(value) ? value : null;
}

/**
 * A chave do pedido de login deste navegador: a que já está no cookie (os
 * links pedidos antes, ainda válidos, continuam valendo aqui) ou uma nova.
 */
export function loginBrowserKeyFor(jar: Pick<LoginBrowserCookieJar, "get">): string {
  return readLoginBrowserKey(jar) ?? generateToken();
}

/**
 * A chave deste navegador confere com o hash guardado no token? Comparação
 * em tempo constante. Chave ausente ou fora do formato, hash null ou
 * ilegível: false. Nunca lança.
 */
export function isSameLoginBrowser(key: string | null, storedHash: string | null): boolean {
  if (key === null || !isTokenFormat(key)) return false;
  if (storedHash === null || !TOKEN_HASH_PATTERN.test(storedHash)) return false;
  return timingSafeEqual(Buffer.from(hashToken(key), "hex"), Buffer.from(storedHash, "hex"));
}
