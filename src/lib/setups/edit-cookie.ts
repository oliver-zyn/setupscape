import { EDIT_SECRET_PATTERN } from "./edit-secret";
import type { SetupRepository } from "./repository";
import { isValidSlug } from "./slug";

/**
 * Cookie com o segredo de edição de um setup salvo sem conta, um por slug:
 * `setupscape_edicao_<slug>`. Só este navegador consegue assumir o setup
 * depois (o servidor guarda só o hash). Nunca vai na URL nem no HTML.
 */
export const EDIT_COOKIE_PREFIX = "setupscape_edicao_";

/** O pedaço de `cookies()` que estas funções usam (o mesmo do Next). */
export interface EditCookieJar {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options: EditCookieOptions): void;
  delete(name: string): void;
}

export interface EditCookieOptions {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  expires: Date;
}

/** Nome do cookie do slug, ou null se o slug não tem o formato de um slug. */
export function editCookieName(slug: string): string | null {
  return isValidSlug(slug) ? `${EDIT_COOKIE_PREFIX}${slug}` : null;
}

/**
 * httpOnly (o JavaScript da página não lê), SameSite=Lax, Secure em produção,
 * caminho / (a confirmação do login, em /entrar, também precisa ler) e
 * validade igual à do setup: 7 dias, a mesma `expira_em`.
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
 * com no máximo `limit`, contando o novo. Recebe os nomes na ordem do
 * cabeçalho Cookie, que lista os cookies de mesmo caminho do mais antigo para
 * o mais novo (RFC 6265, 5.4); todos estes usam o caminho /, então os
 * primeiros são os mais antigos. Outros cookies são ignorados.
 */
export function editCookiesToDrop(
  cookieNames: readonly string[],
  limit: number = MAX_EDIT_COOKIES,
): string[] {
  const names = [...new Set(cookieNames)].filter((name) => name.startsWith(EDIT_COOKIE_PREFIX));
  const excess = names.length - Math.max(limit - 1, 0);
  return excess > 0 ? names.slice(0, excess) : [];
}

/** Segredo guardado neste navegador para o slug, ou null (ausente ou fora do formato). */
export function readEditSecret(jar: Pick<EditCookieJar, "get">, slug: string): string | null {
  const name = editCookieName(slug);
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
}): Promise<ClaimWithCookieResult> {
  const { jar, slug, donoId, setups } = input;
  const name = editCookieName(slug);
  const segredo = readEditSecret(jar, slug);
  if (name === null || segredo === null) return "no_secret";
  const result = await setups.claim({ slug, dono_id: donoId, segredo });
  jar.delete(name);
  return result.ok ? "claimed" : result.reason;
}
