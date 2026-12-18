export type CopyStatus = "idle" | "copied" | "failed";

/** Tempo até a mensagem de "copiado" sumir. */
export const COPY_MESSAGE_MS = 4000;

/** Espaço que não quebra linha: muda o texto sem mudar o que se vê. */
const INVISIBLE_SUFFIX = " ";

/**
 * Texto do `role="status"` a cada clique. O leitor de tela só anuncia quando o texto muda: o mesmo aviso ganha um
 * espaço invisível no fim em cliques alternados.
 */
export function copyAnnouncement(message: string, attempt: number): string {
  if (message === "") return "";
  return attempt % 2 === 0 ? `${message}${INVISIBLE_SUFFIX}` : message;
}
