import { appUrlForMetadata } from "./app-url";

/** As variáveis que decidem o nome: NODE_ENV e APP_URL (o `process.env` do servidor). */
export type CookieEnv = Readonly<Record<string, string | undefined>>;

/**
 * Prefixo que o navegador só aceita num cookie com Secure, Path=/ e sem
 * Domain, gravado por uma página https: um subdomínio ou uma página http do
 * mesmo domínio não consegue gravar nem trocar o cookie (fixação de sessão).
 */
export const HOST_COOKIE_PREFIX = "__Host-";

/**
 * Os cookies do login levam `__Host-`? Só em produção com APP_URL em https.
 * No desenvolvimento (http://localhost) e no build testado por http, o
 * navegador recusaria o cookie: os nomes ficam os de sempre.
 */
export function usesHostCookiePrefix(env: CookieEnv): boolean {
  if (env.NODE_ENV !== "production") return false;
  return appUrlForMetadata(env)?.startsWith("https:") === true;
}

/**
 * Nome do cookie neste ambiente: `base` ou `__Host-<base>`. Quem lê e quem
 * grava passam por aqui, então os dois usam sempre o mesmo nome; o nome sem
 * prefixo não é lido em produção (um cookie plantado com ele não vale).
 */
export function cookieName(base: string, env: CookieEnv): string {
  return usesHostCookiePrefix(env) ? `${HOST_COOKIE_PREFIX}${base}` : base;
}

/** O que `cookies().delete` do Next recebe para apagar um destes cookies. */
export interface CookieDeletion {
  name: string;
  path: "/";
  secure: boolean;
}

/**
 * Apagar é gravar o cookie vencido, e o navegador aplica as mesmas regras do
 * prefixo: sem Secure e Path=/ no cabeçalho, o pedido de apagar um `__Host-`
 * é ignorado e o cookie fica. `cookies().delete(nome)` sai sem Secure, por
 * isso estes cookies se apagam com este objeto. Secure como na gravação:
 * em produção.
 */
export function cookieDeletion(base: string, env: CookieEnv): CookieDeletion {
  return { name: cookieName(base, env), path: "/", secure: env.NODE_ENV === "production" };
}
