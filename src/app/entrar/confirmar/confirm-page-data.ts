import type { CookieEnv } from "@/lib/auth/cookie-name";
import { isSameLoginBrowser, readLoginBrowserKey } from "@/lib/auth/login-browser";
import { maskEmail } from "@/lib/auth/mask-email";
import type { LoginTokenRepository, LoginTokenRequest } from "@/lib/auth/repository";
import { isTokenFormat } from "@/lib/auth/token";
import { readEditSecret, type EditCookieJar } from "@/lib/setups/edit-cookie";
import type { SetupRepository } from "@/lib/setups/repository";
import { slugFromSetupPath } from "@/lib/setups/share-path";

/**
 * - `ready`: o token vale; a tela mostra o botão e o e-mail já mascarado. O
 *   e-mail inteiro fica no servidor e nunca chega ao navegador. Com
 *   `offerClaim`, a tela pergunta se o setup do retorno vai para a conta.
 * - `invalid`: token fora do formato, desconhecido, usado ou vencido, sem
 *   distinguir os casos.
 */
export type ConfirmPageData =
  | { status: "ready"; token: string; maskedEmail: string; offerClaim: boolean }
  | { status: "invalid" };

export interface ConfirmPageDeps {
  tokens: Pick<LoginTokenRepository, "peek">;
  /** Cookies deste navegador: a chave do pedido de login e o segredo de edição do setup. */
  jar: Pick<EditCookieJar, "get">;
  setups: Pick<SetupRepository, "getBySlug">;
  /** Ambiente do servidor: decide o nome do cookie da chave do pedido (veja `cookieName`). */
  env: CookieEnv;
}

/**
 * Dados de /entrar/confirmar a partir do `?token=` da URL (o primeiro, se
 * vier repetido). Só lê: quem gasta o token e guarda o setup é o clique.
 */
export async function loadConfirmPageData(
  tokenParam: string | string[] | undefined,
  deps: ConfirmPageDeps,
): Promise<ConfirmPageData> {
  const token = Array.isArray(tokenParam) ? tokenParam[0] : tokenParam;
  if (!isTokenFormat(token)) return { status: "invalid" };
  const request = await deps.tokens.peek(token);
  if (request === null) return { status: "invalid" };
  return {
    status: "ready",
    token,
    maskedEmail: maskEmail(request.email),
    offerClaim: await canOfferClaim(request, deps),
  };
}

/**
 * O link foi pedido neste navegador (a chave do cookie confere com o hash do
 * token), o retorno é `/s/<slug>`, este navegador tem o segredo de edição
 * desse setup e ele ainda existe sem dono (a mesma regra do "Guardar na minha
 * conta" de `/s/[slug]`). Quem pede o link escolhe o retorno: um link pedido
 * em outro navegador nunca pergunta, e mesmo aqui é uma pergunta, nunca uma
 * ação automática.
 */
async function canOfferClaim(
  request: LoginTokenRequest,
  deps: Pick<ConfirmPageDeps, "jar" | "setups" | "env">,
): Promise<boolean> {
  const browserKey = readLoginBrowserKey(deps.jar, deps.env);
  if (!isSameLoginBrowser(browserKey, request.navegador_hash)) return false;
  const slug = slugFromSetupPath(request.retorno);
  if (slug === null || readEditSecret(deps.jar, slug, deps.env) === null) return false;
  const setup = await deps.setups.getBySlug(slug);
  return setup !== null && setup.expira_em !== null;
}
