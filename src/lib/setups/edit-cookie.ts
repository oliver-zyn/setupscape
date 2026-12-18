import {
  cookieDeletion,
  cookieName,
  type CookieDeletion,
  type CookieEnv,
} from "@/lib/auth/cookie-name";
import { EDIT_SECRET_PATTERN } from "./edit-secret";
import type { SetupRepository } from "./repository";
import { isValidSlug } from "./slug";

/**
 * Começo do nome base do cookie com o segredo de edição de um setup sem conta, um por slug. Nunca vai na URL nem
 * no HTML: só este navegador consegue assumir o setup depois.
 */
export const EDIT_COOKIE_PREFIX = "setupscape_edicao_";

export interface EditCookieJar {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options: EditCookieOptions): void;
  /** Sempre com o objeto: só o nome sai sem Secure, e o navegador não apaga um `__Host-`. */
  delete(cookie: CookieDeletion): void;
}

export interface EditCookieOptions {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  expires: Date;
}

function editCookieBase(slug: string): string | null {
  return isValidSlug(slug) ? `${EDIT_COOKIE_PREFIX}${slug}` : null;
}

export function editCookieName(slug: string, env: CookieEnv): string | null {
  const base = editCookieBase(slug);
  return base === null ? null : cookieName(base, env);
}

/**
 * httpOnly, SameSite=Lax, Secure em produção, Path=/ (a confirmação do login, em /entrar, também lê; e o
 * `__Host-` exige) e a validade do setup: 7 dias, a mesma `expira_em`.
 */
export function editCookieOptions(
  expiraEm: string,
  nodeEnv: string | undefined,
): EditCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: nodeEnv === "production",
    path: "/",
    expires: new Date(expiraEm),
  };
}

/** Quantos segredos de edição um navegador guarda: cada um vai em toda requisição. */
export const MAX_EDIT_COOKIES = 20;

/**
 * Cookies de edição a apagar antes de gravar mais um, para ficarem no máximo `limit`. Os nomes vêm na ordem do
 * cabeçalho Cookie, que lista os de mesmo caminho do mais antigo ao mais novo (RFC 6265, 5.4).
 */
export function editCookiesToDrop(
  cookieNames: readonly string[],
  env: CookieEnv,
  limit: number = MAX_EDIT_COOKIES,
): CookieDeletion[] {
  const prefix = cookieName(EDIT_COOKIE_PREFIX, env);
  const names = [...new Set(cookieNames)].filter((name) => name.startsWith(prefix));
  const excess = names.length - Math.max(limit - 1, 0);
  if (excess <= 0) return [];
  return names
    .slice(0, excess)
    .map((name) => cookieDeletion(`${EDIT_COOKIE_PREFIX}${name.slice(prefix.length)}`, env));
}

export function readEditSecret(
  jar: Pick<EditCookieJar, "get">,
  slug: string,
  env: CookieEnv,
): string | null {
  const name = editCookieName(slug, env);
  if (name === null) return null;
  const value = jar.get(name)?.value;
  return value !== undefined && EDIT_SECRET_PATTERN.test(value) ? value : null;
}

export type ClaimWithCookieResult = "claimed" | "no_secret" | "not_found" | "forbidden";

/** Assume o setup com o segredo do cookie. O cookie é apagado com qualquer resposta do repositório. */
export async function claimWithEditCookie(input: {
  jar: EditCookieJar;
  slug: string;
  donoId: string;
  setups: Pick<SetupRepository, "claim">;
  env: CookieEnv;
}): Promise<ClaimWithCookieResult> {
  const { jar, slug, donoId, setups, env } = input;
  const base = editCookieBase(slug);
  const segredo = readEditSecret(jar, slug, env);
  if (base === null || segredo === null) return "no_secret";
  const result = await setups.claim({ slug, dono_id: donoId, segredo });
  jar.delete(cookieDeletion(base, env));
  return result.ok ? "claimed" : result.reason;
}

/** Há algum cookie de edição com o nome deste ambiente (este navegador já salvou um setup sem conta)? */
export function hasEditCookies(cookieNames: readonly string[], env: CookieEnv): boolean {
  const prefix = cookieName(EDIT_COOKIE_PREFIX, env);
  return cookieNames.some((name) => name.startsWith(prefix) && name.length > prefix.length);
}
