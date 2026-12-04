/** Cookie com o token de sessão em texto aberto (o servidor guarda só o hash). */
export const SESSION_COOKIE_NAME = "setupscape_sessao";

export interface SessionCookieOptions {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  expires: Date;
}

/**
 * httpOnly (o JavaScript da página não lê), SameSite=Lax (não vai em POST de
 * outro site), Secure em produção e válido até a sessão vencer.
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
