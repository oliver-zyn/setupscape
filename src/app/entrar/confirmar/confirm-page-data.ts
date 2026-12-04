import { maskEmail } from "@/lib/auth/mask-email";
import type { LoginTokenRepository } from "@/lib/auth/repository";
import { isTokenFormat } from "@/lib/auth/token";

/**
 * - `ready`: o token vale; a tela mostra o botão e o e-mail já mascarado. O
 *   e-mail inteiro fica no servidor e nunca chega ao navegador.
 * - `invalid`: token fora do formato, desconhecido, usado ou vencido, sem
 *   distinguir os casos.
 */
export type ConfirmPageData =
  | { status: "ready"; token: string; maskedEmail: string }
  | { status: "invalid" };

/**
 * Dados de /entrar/confirmar a partir do `?token=` da URL (o primeiro, se
 * vier repetido). Só lê o token: quem gasta é o clique em "Entrar".
 */
export async function loadConfirmPageData(
  tokenParam: string | string[] | undefined,
  tokens: Pick<LoginTokenRepository, "peekEmail">,
): Promise<ConfirmPageData> {
  const token = Array.isArray(tokenParam) ? tokenParam[0] : tokenParam;
  if (!isTokenFormat(token)) return { status: "invalid" };
  const email = await tokens.peekEmail(token);
  if (email === null) return { status: "invalid" };
  return { status: "ready", token, maskedEmail: maskEmail(email) };
}
