import { cookieDeletion, cookieName, type CookieDeletion, type CookieEnv } from "./cookie-name";

/**
 * Nome base do cookie com o token de sessão em texto aberto (o servidor guarda
 * só o hash). O nome gravado e lido vem de `sessionCookieName`: em produção
 * com APP_URL https, `__Host-setupscape_sessao`.
 */
export const SESSION_COOKIE_NAME = "setupscape_sessao";

/** Nome do cookie de sessão neste ambiente (veja `cookieName`). */
export function sessionCookieName(env: CookieEnv): string {
  return cookieName(SESSION_COOKIE_NAME, env);
}

/** Para `cookies().delete`: apaga o cookie de sessão também com o prefixo `__Host-`. */
export function sessionCookieDeletion(env: CookieEnv): CookieDeletion {
  return cookieDeletion(SESSION_COOKIE_NAME, env);
}

export interface SessionCookieOptions {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  expires: Date;
}

/**
 * httpOnly (o JavaScript da página não lê), SameSite=Lax (não vai em POST de
 * outro site), Secure em produção e válido até a sessão vencer. Caminho / e
 * sem Domain, como o prefixo `__Host-` exige.
 */
export function sessionCookieOptions(
  expiraEm: string,
  nodeEnv: string | undefined,
): SessionCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: nodeEnv === "production",
    path: "/",
    expires: new Date(expiraEm),
  };
}
