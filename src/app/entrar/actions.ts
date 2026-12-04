"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolveAppUrl } from "@/lib/auth/app-url";
import type { ConfirmLoginState, LoginRequestState } from "@/lib/auth/login-form";
import { confirmMagicLink, requestMagicLink } from "@/lib/auth/magic-link";
import { getLoginRequestLimiter } from "@/lib/auth/rate-limit";
import { EMAIL_MAX_LENGTH } from "@/lib/auth/email";
import { SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/auth/session-cookie";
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
 * servidor (a pessoa vê a página de erro).
 */
export async function requestLoginAction(
  _previous: LoginRequestState,
  formData: FormData,
): Promise<LoginRequestState> {
  const appUrl = resolveAppUrl(process.env);
  const email = formData.get("email");
  const result = await requestMagicLink(
    { email, returnTo: formData.get("returnTo") },
    {
      tokens: getLoginTokenRepository(),
      sendMail: (message) => getMailSender().send(message),
      limiter: getLoginRequestLimiter(),
      appUrl,
    },
  );
  const typed = typeof email === "string" ? email.slice(0, EMAIL_MAX_LENGTH) : "";
  return { status: result.status, email: typed };
}

/**
 * Botão "Entrar" de /entrar/confirmar: consome o token, abre a sessão, grava
 * o cookie e volta para o caminho guardado no pedido (ou para a página
 * inicial). A sessão anterior deste navegador, se houver, é apagada. Se o
 * retorno é um setup salvo sem conta neste navegador, ele passa para a conta.
 */
export async function confirmLoginAction(
  _previous: ConfirmLoginState,
  formData: FormData,
): Promise<ConfirmLoginState> {
  const sessions = getSessionRepository();
  const result = await confirmMagicLink(formData.get("token"), {
    tokens: getLoginTokenRepository(),
    users: getUserRepository(),
    sessions,
  });
  if (!result.ok) return { status: "invalid_token" };

  const store = await cookies();
  const previousToken = store.get(SESSION_COOKIE_NAME)?.value;
  if (previousToken) await sessions.delete(previousToken);
  store.set(
    SESSION_COOKIE_NAME,
    result.session.token,
    sessionCookieOptions(result.session.expira_em, process.env.NODE_ENV),
  );
  await claimSetupFromReturnTo(store, result.returnTo, result.user.id);
  redirect(result.returnTo ?? "/");
}

/**
 * Login pedido a partir de `/s/<slug>`: se este navegador salvou o setup sem
 * conta (tem o cookie do segredo), o setup passa para a conta. Link aberto em
 * outro aparelho não tem o cookie e não assume nada; o botão "Guardar na
 * minha conta" resolve quando a pessoa voltar ao navegador original. Uma
 * falha aqui não desfaz o login: vai para o log e o botão continua na página.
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
