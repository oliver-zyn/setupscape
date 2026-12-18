import { appUrlForMetadata } from "./app-url";

export type CookieEnv = Readonly<Record<string, string | undefined>>;

/**
 * Prefixo que o navegador só aceita com Secure, Path=/ e sem Domain, numa página https: impede que um subdomínio ou
 * uma página http grave o cookie (fixação de sessão).
 */
export const HOST_COOKIE_PREFIX = "__Host-";

/** Só em produção com APP_URL em https: por http (desenvolvimento, build testado) o navegador recusaria o cookie. */
export function usesHostCookiePrefix(env: CookieEnv): boolean {
  if (env.NODE_ENV !== "production") return false;
  return appUrlForMetadata(env)?.startsWith("https:") === true;
}

/**
 * `base` ou `__Host-<base>`, para quem lê e quem grava. Em produção, o nome sem prefixo não é lido: um cookie
 * plantado com ele não vale.
 */
export function cookieName(base: string, env: CookieEnv): string {
  return usesHostCookiePrefix(env) ? `${HOST_COOKIE_PREFIX}${base}` : base;
}

export interface CookieDeletion {
  name: string;
  path: "/";
  secure: boolean;
}

/**
 * O navegador só apaga um `__Host-` com Secure e Path=/ no cabeçalho, e `cookies().delete(nome)` sai sem Secure:
 * estes cookies se apagam com este objeto.
 */
export function cookieDeletion(base: string, env: CookieEnv): CookieDeletion {
  return { name: cookieName(base, env), path: "/", secure: env.NODE_ENV === "production" };
}
