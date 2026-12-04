/** Estados e textos dos formulários de /entrar e /entrar/confirmar. */

export type LoginRequestStatus = "idle" | "accepted" | "invalid_email" | "send_failed";

export interface LoginRequestState {
  status: LoginRequestStatus;
  /** O que a pessoa digitou, para o campo não esvaziar depois do envio. */
  email: string;
}

export const INITIAL_LOGIN_REQUEST_STATE: LoginRequestState = { status: "idle", email: "" };

export const LOGIN_REQUEST_MESSAGES: Record<Exclude<LoginRequestStatus, "idle">, string> = {
  accepted:
    "Se o e-mail for válido, mandamos um link de acesso. Ele vale por 15 minutos. " +
    "Não chegou? Espere um minuto e peça de novo.",
  invalid_email: "Digite um e-mail válido, como nome@exemplo.com.",
  send_failed: "Não deu para enviar o link agora. Tente de novo em instantes.",
};

export interface ConfirmLoginState {
  status: "idle" | "invalid_token";
}

export const INITIAL_CONFIRM_LOGIN_STATE: ConfirmLoginState = { status: "idle" };
