/** `send_failed` também responde ao pedido de fora do site (veja `isSameOriginRequest`); o motivo fica no log. */
export type LoginRequestStatus = "idle" | "accepted" | "invalid_email" | "send_failed";

export interface LoginRequestState {
  status: LoginRequestStatus;
  /** O que a pessoa digitou, para o campo não esvaziar depois do envio. */
  email: string;
}

export const INITIAL_LOGIN_REQUEST_STATE: LoginRequestState = { status: "idle", email: "" };

/** Dica depois de "Mandamos o link": o limite de pedidos também responde "mandamos". */
export const LOGIN_SENT_HINT = "Ele vale por 15 minutos. Não chegou? Espere um minuto e peça de novo.";

/** Erros do pedido: o que houve e o que fazer, sem pedir desculpa. */
export const LOGIN_REQUEST_ERRORS: Record<Exclude<LoginRequestStatus, "idle" | "accepted">, string> = {
  invalid_email: "Digite um e-mail válido, como nome@exemplo.com.",
  send_failed: "Não deu para enviar o link agora. Tente de novo em instantes.",
};

/** `refused`: o pedido não veio de uma página do site; nada muda e o link continua valendo. */
export interface ConfirmLoginState {
  status: "idle" | "invalid_token" | "refused";
}

export const INITIAL_CONFIRM_LOGIN_STATE: ConfirmLoginState = { status: "idle" };

export const CONFIRM_LOGIN_REFUSED_MESSAGE =
  "Não deu para confirmar o acesso por aqui. Abra de novo o link do e-mail neste navegador.";

/** Botão "Entrar e guardar o setup": só com este campo e valor o login passa o setup do retorno para a conta. */
export const CLAIM_SETUP_FIELD = "guardar";
export const CLAIM_SETUP_VALUE = "sim";
