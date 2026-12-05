/** Estados e textos dos formulários de /entrar e /entrar/confirmar. */

/**
 * `send_failed` também responde ao pedido recusado por não vir de uma página
 * do site (veja `isSameOriginRequest`): nada foi enviado, e o motivo fica no
 * log do servidor.
 */
export type LoginRequestStatus = "idle" | "accepted" | "invalid_email" | "send_failed";

export interface LoginRequestState {
  status: LoginRequestStatus;
  /** O que a pessoa digitou, para o campo não esvaziar depois do envio. */
  email: string;
}

export const INITIAL_LOGIN_REQUEST_STATE: LoginRequestState = { status: "idle", email: "" };

/**
 * Depois de "Mandamos o link para fu***@…": quanto tempo ele vale e o que
 * fazer se não chegar (o limite de pedidos também responde "mandamos").
 */
export const LOGIN_SENT_HINT = "Ele vale por 15 minutos. Não chegou? Espere um minuto e peça de novo.";

/** Erros do pedido: o que houve e o que fazer, sem pedir desculpa. */
export const LOGIN_REQUEST_ERRORS: Record<Exclude<LoginRequestStatus, "idle" | "accepted">, string> = {
  invalid_email: "Digite um e-mail válido, como nome@exemplo.com.",
  send_failed: "Não deu para enviar o link agora. Tente de novo em instantes.",
};

/**
 * - `invalid_token`: link vencido, usado ou quebrado (a tela troca pelo aviso).
 * - `refused`: o pedido não veio de uma página do site (veja
 *   `isSameOriginRequest`); nada muda e o link continua valendo.
 */
export interface ConfirmLoginState {
  status: "idle" | "invalid_token" | "refused";
}

export const INITIAL_CONFIRM_LOGIN_STATE: ConfirmLoginState = { status: "idle" };

export const CONFIRM_LOGIN_REFUSED_MESSAGE =
  "Não deu para confirmar o acesso por aqui. Abra de novo o link do e-mail neste navegador.";

/**
 * Botão "Entrar e guardar o setup" de /entrar/confirmar: só com este campo e
 * este valor o setup do retorno passa para a conta. Sem ele ("Só entrar" ou
 * qualquer outro envio), o login não mexe em setup nenhum.
 */
export const CLAIM_SETUP_FIELD = "guardar";
export const CLAIM_SETUP_VALUE = "sim";
