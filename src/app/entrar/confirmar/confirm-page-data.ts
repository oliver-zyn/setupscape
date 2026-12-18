import type { CookieEnv } from "@/lib/auth/cookie-name";
import { isSameLoginBrowser, readLoginBrowserKey } from "@/lib/auth/login-browser";
import { maskEmail } from "@/lib/auth/mask-email";
import type { LoginTokenRepository, LoginTokenRequest } from "@/lib/auth/repository";
import { isTokenFormat } from "@/lib/auth/token";
import { readEditSecret, type EditCookieJar } from "@/lib/setups/edit-cookie";
import type { SetupRepository } from "@/lib/setups/repository";
import { slugFromSetupPath } from "@/lib/setups/share-path";

/** `ready`: o token vale (o e-mail inteiro fica no servidor); `invalid`: qualquer token ruim, sem distinguir. */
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

/** Dados de /entrar/confirmar a partir do `?token=` (o primeiro). Só lê: quem gasta o token é o clique. */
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
 * Só pergunta se o link foi pedido neste navegador, o retorno é `/s/<slug>` e este navegador tem o segredo de
 * edição desse setup, ainda sem dono. Mesmo assim é uma pergunta, nunca uma ação automática.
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
