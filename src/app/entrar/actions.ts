"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { resolveAppUrl } from "@/lib/auth/app-url";
import {
  CLAIM_SETUP_FIELD,
  CLAIM_SETUP_VALUE,
  type ConfirmLoginState,
  type LoginRequestState,
} from "@/lib/auth/login-form";
import {
  LOGIN_BROWSER_COOKIE,
  isSameLoginBrowser,
  loginBrowserCookieOptions,
  loginBrowserKeyFor,
  readLoginBrowserKey,
} from "@/lib/auth/login-browser";
import { confirmMagicLink, requestMagicLink } from "@/lib/auth/magic-link";
import { getLoginRequestLimiter } from "@/lib/auth/rate-limit";
import { isSameOriginRequest } from "@/lib/auth/request-origin";
import { EMAIL_MAX_LENGTH } from "@/lib/auth/email";
import { SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/auth/session-cookie";
import { hashToken } from "@/lib/auth/token";
import {
  getLoginTokenRepository,
  getMailSender,
  getSessionRepository,
  getSetupRepository,
  getUserRepository,
} from "@/lib/server/repositories";
import { claimWithEditCookie, type EditCookieJar } from "@/lib/setups/edit-cookie";
import { slugFromSetupPath } from "@/lib/setups/share-path";

/**
 * Formulário de /entrar: manda o link de acesso por e-mail. APP_URL ausente
 * em produção é erro de configuração, não falha de envio: lança AppUrlError
 * antes de criar token ou limitar o e-mail, e a mensagem vai para o log do
 * servidor (a pessoa vê a página de erro). O token guarda o hash da chave
 * deste navegador, que vai para um cookie httpOnly (veja login-browser.ts):
 * só aqui a confirmação vai oferecer guardar o setup do retorno.
 */
export async function requestLoginAction(
  _previous: LoginRequestState,
  formData: FormData,
): Promise<LoginRequestState> {
  const appUrl = resolveAppUrl(process.env);
  const store = await cookies();
  const browserKey = loginBrowserKeyFor(store);
  const email = formData.get("email");
  const result = await requestMagicLink(
    { email, returnTo: formData.get("returnTo"), browserKeyHash: hashToken(browserKey) },
    {
      tokens: getLoginTokenRepository(),
      sendMail: (message) => getMailSender().send(message),
      limiter: getLoginRequestLimiter(),
      appUrl,
    },
  );
  if (result.status === "accepted") {
    store.set(
      LOGIN_BROWSER_COOKIE,
      browserKey,
      loginBrowserCookieOptions(new Date(), process.env.NODE_ENV),
    );
  }
  const typed = typeof email === "string" ? email.slice(0, EMAIL_MAX_LENGTH) : "";
  return { status: result.status, email: typed };
}

/**
 * Botões de /entrar/confirmar: consome o token, abre a sessão, grava o cookie
 * e volta para o caminho guardado no pedido (ou para a página inicial). A
 * sessão anterior deste navegador, se houver, é apagada.
 *
 * O login sozinho nunca dá dono a um setup: quem pede o link escolhe o
 * retorno, então um link pedido por outra pessoa com `retorno=/s/<slug>`
 * levaria o setup salvo aqui para a conta dela. O setup do retorno só passa
 * para a conta com o botão "Entrar e guardar o setup" (campo
 * CLAIM_SETUP_FIELD), que a tela mostra junto do e-mail mascarado da conta,
 * e só se o link foi pedido neste navegador (a chave do cookie confere com o
 * hash do token). A chave sai do navegador assim que o token é gasto.
 * Pedido que não vem de uma página do site é recusado antes de gastar o
 * token, sem abrir sessão nem mexer em setup.
 */
export async function confirmLoginAction(
  _previous: ConfirmLoginState,
  formData: FormData,
): Promise<ConfirmLoginState> {
  if (!isSameOriginRequest(await headers(), process.env)) {
    console.warn("[login] confirmação recusada: o pedido não veio de uma página do site");
    return { status: "refused" };
  }
  const sessions = getSessionRepository();
  const result = await confirmMagicLink(formData.get("token"), {
    tokens: getLoginTokenRepository(),
    users: getUserRepository(),
    sessions,
  });
  if (!result.ok) return { status: "invalid_token" };

  const store = await cookies();
  const browserKey = readLoginBrowserKey(store);
  if (store.get(LOGIN_BROWSER_COOKIE)) store.delete(LOGIN_BROWSER_COOKIE);
  const previousToken = store.get(SESSION_COOKIE_NAME)?.value;
  if (previousToken) await sessions.delete(previousToken);
  store.set(
    SESSION_COOKIE_NAME,
    result.session.token,
    sessionCookieOptions(result.session.expira_em, process.env.NODE_ENV),
  );
  const chosen = formData.get(CLAIM_SETUP_FIELD) === CLAIM_SETUP_VALUE;
  if (chosen && isSameLoginBrowser(browserKey, result.browserKeyHash)) {
    await claimSetupFromReturnTo(store, result.returnTo, result.user.id);
  }
  redirect(result.returnTo ?? "/");
}

/**
 * "Entrar e guardar o setup" com o retorno em `/s/<slug>`: se este navegador
 * salvou o setup sem conta (tem o cookie do segredo), o setup passa para a
 * conta. Link aberto em outro aparelho não tem o cookie e não assume nada; o
 * botão "Guardar na minha conta" resolve quando a pessoa voltar ao navegador
 * original. Uma falha aqui não desfaz o login: vai para o log e o botão
 * continua na página.
 */
async function claimSetupFromReturnTo(
  store: EditCookieJar,
  returnTo: string | null,
  donoId: string,
): Promise<void> {
  const slug = slugFromSetupPath(returnTo);
  if (slug === null) return;
  try {
    await claimWithEditCookie({ jar: store, slug, donoId, setups: getSetupRepository() });
  } catch (error) {
    console.error("[setups] não deu para guardar o setup na conta ao entrar", error);
  }
}

/** Botão "Sair" do cabeçalho: apaga a sessão no servidor e o cookie. */
export async function signOutAction(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (token) await getSessionRepository().delete(token);
  store.delete(SESSION_COOKIE_NAME);
  redirect("/");
}
