// Só servidor: grava em disco com node:fs. Nada é enviado de verdade.
import "server-only";
import path from "node:path";
import { appendLine, enqueueForFile } from "../server/file-store";
import { parseMailMessage, type MailSender } from "./mail";

export const MAIL_OUTBOX_FILE = "mail-outbox.jsonl";

export interface DevMailSenderOptions {
  /** Pasta já validada (veja resolveDataDir). A caixa é `<dir>/mail-outbox.jsonl`. */
  dir: string;
  now?: () => Date;
  logger?: Pick<Console, "info">;
}

/**
 * E-mail de desenvolvimento: imprime destinatário, assunto e link no console
 * do servidor e acrescenta a mensagem, uma por linha em JSON, à caixa de saída
 * em DATA_DIR, para o dono achar o link de login sem serviço de e-mail.
 */
export function createDevMailSender(options: DevMailSenderOptions): MailSender {
  const file = path.join(options.dir, MAIL_OUTBOX_FILE);
  const now = options.now ?? (() => new Date());
  const logger = options.logger ?? console;

  return {
    async send(input) {
      const message = parseMailMessage(input);
      const entry = { enviado_em: now().toISOString(), ...message };
      await enqueueForFile(file, () => appendLine(file, JSON.stringify(entry)));
      const link = message.link ? `\n  link: ${message.link}` : "";
      logger.info(`[e-mail de desenvolvimento] para ${message.para}: ${message.assunto}${link}`);
    },
  };
}
