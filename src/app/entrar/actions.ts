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
  isSameLoginBrowser,
  loginBrowserCookieDeletion,
  loginBrowserCookieName,
  loginBrowserCookieOptions,
  loginBrowserKeyFor,
  readLoginBrowserKey,
} from "@/lib/auth/login-browser";
import { confirmMagicLink, requestMagicLink } from "@/lib/auth/magic-link";
import { getLoginRequestLimiter } from "@/lib/auth/rate-limit";
import { isSameOriginRequest } from "@/lib/auth/request-origin";
import { EMAIL_MAX_LENGTH } from "@/lib/auth/email";
import {
  sessionCookieDeletion,
  sessionCookieName,
  sessionCookieOptions,
} from "@/lib/auth/session-cookie";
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
 *
 * Pedido que não vem de uma página do site (a mesma regra da confirmação, em
 * `isSameOriginRequest`, sem depender da checagem do Next) é recusado antes
 * de criar token, gravar a chave ou contar no limite de pedidos. A resposta é
 * o erro curto que o formulário já mostra ("Não deu para enviar o link
 * agora"), e o motivo vai para o log do servidor.
 */
export async function requestLoginAction(
  _previous: LoginRequestState,
  formData: FormData,
): Promise<LoginRequestState> {
  const appUrl = resolveAppUrl(process.env);
  const email = formData.get("email");
  const typed = typeof email === "string" ? email.slice(0, EMAIL_MAX_LENGTH) : "";
  if (!isSameOriginRequest(await headers(), process.env)) {
    console.warn("[login] pedido do link recusado: o pedido não veio de uma página do site");
    return { status: "send_failed", email: typed };
  }
  const store = await cookies();
  const browserKey = loginBrowserKeyFor(store, process.env);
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
      loginBrowserCookieName(process.env),
      browserKey,
      loginBrowserCookieOptions(new Date(), process.env.NODE_ENV),
    );
  }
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
  const browserKey = readLoginBrowserKey(store, process.env);
  if (store.get(loginBrowserCookieName(process.env))) {
    store.delete(loginBrowserCookieDeletion(process.env));
  }
  const sessionCookie = sessionCookieName(process.env);
  const previousToken = store.get(sessionCookie)?.value;
  if (previousToken) await sessions.delete(previousToken);
  store.set(
    sessionCookie,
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
    await claimWithEditCookie({
      jar: store,
      slug,
      donoId,
      setups: getSetupRepository(),
      env: process.env,
    });
  } catch (error) {
    console.error("[setups] não deu para guardar o setup na conta ao entrar", error);
  }
}

/** Botão "Sair" do cabeçalho: apaga a sessão no servidor e o cookie. */
export async function signOutAction(): Promise<void> {
  const store = await cookies();
  const token = store.get(sessionCookieName(process.env))?.value;
  if (token) await getSessionRepository().delete(token);
  store.delete(sessionCookieDeletion(process.env));
  redirect("/");
}
