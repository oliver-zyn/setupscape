import { SITE_NAME } from "@/lib/site";
import { normalizeEmail } from "./email";
import type { MailMessage } from "./mail";
import type { RateLimiter } from "./rate-limit";
import type {
  IssuedToken,
  LoginTokenRepository,
  SessionRepository,
  User,
  UserRepository,
} from "./repository";
import { sanitizeReturnTo } from "./return-to";
import { isTokenFormat } from "./token";

/** Página que recebe o link do e-mail. Ela não consome o token no GET. */
export const LOGIN_CONFIRM_PATH = "/entrar/confirmar";

/** `<appUrl>/entrar/confirmar?token=...` */
export function buildMagicLink(appUrl: string, token: string): string {
  const url = new URL(LOGIN_CONFIRM_PATH, appUrl);
  url.searchParams.set("token", token);
  return url.href;
}

export function buildLoginEmail(email: string, link: string): MailMessage {
  return {
    para: email,
    assunto: `Seu link para entrar no ${SITE_NAME}`,
    texto:
      `Use o link abaixo para entrar no ${SITE_NAME}. ` +
      "Ele vale por 15 minutos e funciona uma vez só.\n\n" +
      `${link}\n\n` +
      "Se você não pediu este acesso, é só ignorar este e-mail.",
    link,
  };
}

export interface RequestMagicLinkInput {
  email: unknown;
  returnTo?: unknown;
  /** SHA-256 da chave do navegador que pediu (veja login-browser.ts), guardado junto do token. */
  browserKeyHash?: string | null;
}

export interface RequestMagicLinkDeps {
  tokens: Pick<LoginTokenRepository, "create">;
  sendMail: (message: MailMessage) => Promise<void>;
  limiter: RateLimiter;
  /** Origem pública do site (veja resolveAppUrl). */
  appUrl: string;
  logger?: Pick<Console, "error">;
}

/**
 * - `accepted`: resposta genérica. Vale tanto para link enviado quanto para
 *   pedido repetido dentro do limite, para a tela não revelar nada sobre o
 *   e-mail. Contas só são criadas na confirmação, então o pedido é igual
 *   para qualquer endereço.
 * - `invalid_email`: o texto não é um e-mail (não revela conta).
 * - `send_failed`: o envio falhou; o limite é liberado para tentar de novo.
 */
export type RequestMagicLinkResult = { status: "accepted" | "invalid_email" | "send_failed" };

/**
 * Cria um token de login de 15 minutos e manda o link por e-mail. Um
 * `returnTo` inválido é descartado em silêncio (o login volta para a página
 * inicial). O token nunca vai para o log daqui: no erro de envio, ele é
 * apagado da mensagem antes de registrar.
 */
export async function requestMagicLink(
  input: RequestMagicLinkInput,
  deps: RequestMagicLinkDeps,
): Promise<RequestMagicLinkResult> {
  const email = normalizeEmail(input.email);
  if (email === null) return { status: "invalid_email" };
  const retorno = sanitizeReturnTo(input.returnTo);
  if (!deps.limiter.tryAcquire(email)) return { status: "accepted" };

  let issued: IssuedToken | null = null;
  try {
    issued = await deps.tokens.create({ email, retorno, navegador_hash: input.browserKeyHash ?? null });
    await deps.sendMail(buildLoginEmail(email, buildMagicLink(deps.appUrl, issued.token)));
    return { status: "accepted" };
  } catch (error) {
    deps.limiter.release(email);
    const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    const redacted = issued ? reason.replaceAll(issued.token, "[token]") : reason;
    (deps.logger ?? console).error(`[login] não deu para enviar o link de acesso (${redacted})`);
    return { status: "send_failed" };
  }
}

export interface ConfirmMagicLinkDeps {
  tokens: Pick<LoginTokenRepository, "consume">;
  users: Pick<UserRepository, "findOrCreateByEmail">;
  sessions: Pick<SessionRepository, "create">;
}

export type ConfirmMagicLinkResult =
  | {
      ok: true;
      user: User;
      session: IssuedToken;
      returnTo: string | null;
      /** Hash da chave do navegador que pediu o link, ou null (veja login-browser.ts). */
      browserKeyHash: string | null;
    }
  | { ok: false; reason: "invalid_token" };

/**
 * Consome o token (uso único), acha ou cria a conta do e-mail e abre uma
 * sessão. Token fora do formato, desconhecido, usado ou vencido:
 * `invalid_token`, sem distinguir os casos.
 */
export async function confirmMagicLink(
  token: unknown,
  deps: ConfirmMagicLinkDeps,
): Promise<ConfirmMagicLinkResult> {
  if (!isTokenFormat(token)) return { ok: false, reason: "invalid_token" };
  const request = await deps.tokens.consume(token);
  if (request === null) return { ok: false, reason: "invalid_token" };
  // O token já foi gasto antes de criar a conta e a sessão: se um desses
  // passos falhar, o link se perde de propósito (o uso único vem primeiro) e
  // a pessoa pede outro.
  const user = await deps.users.findOrCreateByEmail(request.email);
  const session = await deps.sessions.create(user.id);
  return {
    ok: true,
    user,
    session,
    returnTo: sanitizeReturnTo(request.retorno),
    browserKeyHash: request.navegador_hash,
  };
}

export interface SessionLookupDeps {
  sessions: Pick<SessionRepository, "getUserId">;
  users: Pick<UserRepository, "getById">;
}

/** Conta dona do token de sessão do cookie, ou null (sem cookie, sessão vencida ou conta sumida). */
export async function resolveSessionUser(
  token: string | undefined,
  deps: SessionLookupDeps,
): Promise<User | null> {
  if (!isTokenFormat(token)) return null;
  const userId = await deps.sessions.getUserId(token);
  return userId === null ? null : deps.users.getById(userId);
}
