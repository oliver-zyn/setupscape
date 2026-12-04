import * as z from "zod";

/**
 * Envio de e-mail (por enquanto só o link mágico de login). Hoje o adaptador
 * de desenvolvimento só imprime e guarda a mensagem (veja dev-mail-sender.ts);
 * o envio real entra depois, com credenciais só no servidor.
 */
export interface MailSender {
  /** Valida com MailMessageSchema e lança MailValidationError se não passar. */
  send(message: MailMessage): Promise<void>;
}

export const MailMessageSchema = z.strictObject({
  para: z.email().max(254),
  /** Sem quebra de linha: o assunto vira cabeçalho no envio real. */
  assunto: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^\r\n]*$/, "assunto não pode ter quebra de linha"),
  texto: z.string().min(1).max(10_000),
  /** Só http ou https: o link vai num e-mail clicável. */
  link: z.url({ protocol: /^https?$/ }).max(2_000).optional(),
});

export type MailMessage = z.input<typeof MailMessageSchema>;

export class MailValidationError extends Error {
  override name = "MailValidationError";
}

export function parseMailMessage(message: MailMessage): z.output<typeof MailMessageSchema> {
  const parsed = MailMessageSchema.safeParse(message);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.join(".");
    throw new MailValidationError(`e-mail inválido em ${where}: ${issue?.message}`);
  }
  return parsed.data;
}
