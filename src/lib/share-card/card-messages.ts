import { shareCardFileName, type ShareCardFormatId } from "./formats";

/** Estado do download do card, nos botões da página pública. */
export type CardStatus =
  | { kind: "idle" }
  | { kind: "generating"; format: ShareCardFormatId }
  | { kind: "done"; format: ShareCardFormatId }
  | { kind: "error" };

export interface CardSceneState {
  /** A captura da cena existe (o canvas 3D abriu). */
  snapshotReady: boolean;
  /** A cena 3D não abriu neste navegador (o `SceneErrorBoundary` pegou o erro). */
  sceneFailed: boolean;
}

export const CARD_ERROR_MESSAGE = "Não deu para gerar o card. Tente de novo.";

/**
 * Texto ao lado dos botões (o `aria-describedby` deles): diz o que o card
 * traz ou, sem a cena, por que os botões estão desativados. Não muda
 * enquanto o card é gerado: esse aviso vai na região de status.
 */
export function cardHint({ snapshotReady, sceneFailed }: CardSceneState): string {
  if (snapshotReady) return "PNG com a cena na vista e na luz escolhidas, as peças principais e o link.";
  return sceneFailed
    ? "O card precisa da cena 3D, que não abriu neste navegador."
    : "O card usa a cena 3D: espere ela carregar.";
}

/** Aviso da região `role="status"`: gerando ou baixado; vazio nos outros casos. */
export function cardStatusMessage(status: CardStatus, slug: string): string {
  if (status.kind === "generating") return `Gerando o card (${status.format})…`;
  if (status.kind === "done") return `Card baixado: ${shareCardFileName(slug, status.format)}.`;
  return "";
}
