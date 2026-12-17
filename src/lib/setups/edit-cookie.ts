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
 * Cookie com o segredo de edição de um setup salvo sem conta, um por slug:
 * `setupscape_edicao_<slug>` (em produção com APP_URL https,
 * `__Host-setupscape_edicao_<slug>`; veja `cookieName`). Só este navegador
 * consegue assumir o setup depois (o servidor guarda só o hash). Nunca vai na
 * URL nem no HTML. Este é o começo do nome base, sem o `__Host-`.
 */
export const EDIT_COOKIE_PREFIX = "setupscape_edicao_";

/** O pedaço de `cookies()` que estas funções usam (o mesmo do Next). */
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

/** Nome base do cookie do slug, ou null se o slug não tem o formato de um slug. */
function editCookieBase(slug: string): string | null {
  return isValidSlug(slug) ? `${EDIT_COOKIE_PREFIX}${slug}` : null;
}

/** Nome do cookie do slug neste ambiente, ou null se o slug não tem o formato de um slug. */
export function editCookieName(slug: string, env: CookieEnv): string | null {
  const base = editCookieBase(slug);
  return base === null ? null : cookieName(base, env);
}

/**
 * httpOnly (o JavaScript da página não lê), SameSite=Lax, Secure em produção,
 * caminho / (a confirmação do login, em /entrar, também precisa ler; e o
 * prefixo `__Host-` exige Path=/ e nenhum Domain) e validade igual à do
 * setup: 7 dias, a mesma `expira_em`.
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
 * Cookies de edição a apagar antes de gravar mais um, para o navegador ficar
 * com no máximo `limit`, contando o novo, já no formato de `cookies().delete`
 * (com Secure e Path=/, para o navegador aceitar apagar um `__Host-`).
 * Recebe os nomes na ordem do cabeçalho Cookie, que lista os cookies de mesmo
 * caminho do mais antigo para o mais novo (RFC 6265, 5.4); todos estes usam o
 * caminho /, então os primeiros são os mais antigos. Só contam os cookies de
 * edição com o nome deste ambiente; outros cookies são ignorados.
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

/** Segredo guardado neste navegador para o slug, ou null (ausente ou fora do formato). */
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

/**
 * Assume o setup com o segredo do cookie deste navegador. Sem cookie (ou com
 * um fora do formato), nada muda: "no_secret". Com cookie, o cookie é apagado
 * em qualquer resposta do repositório: deu certo, o setup expirou ou o
 * segredo não serve mais (o setup já tem dono ou o cookie foi trocado).
 */
export async function claimWithEditCookie(input: {
  jar: EditCookieJar;
  slug: string;
  donoId: string;
  setups: Pick<SetupRepository, "claim">;
  /** Ambiente do servidor: decide o nome do cookie (veja `cookieName`). */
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

/**
 * Este navegador já salvou algum setup sem conta: há um cookie de edição com
 * o nome deste ambiente (o valor não importa aqui).
 */
export function hasEditCookies(cookieNames: readonly string[], env: CookieEnv): boolean {
  const prefix = cookieName(EDIT_COOKIE_PREFIX, env);
  return cookieNames.some((name) => name.startsWith(prefix) && name.length > prefix.length);
}
