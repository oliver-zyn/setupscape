import { SceneEditError } from "@/lib/scene/edit";

/** Primeira letra maiúscula e ponto final. */
function sentence(text: string): string {
  const trimmed = text.trim().replace(/[.!]+$/u, "");
  return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}.`;
}

/**
 * Mensagem para o painel quando uma edição da cena é recusada. Só trata
 * `SceneEditError`; outro erro é falha do código e segue adiante.
 */
export function editErrorMessage(error: unknown): string {
  if (error instanceof SceneEditError) return sentence(error.message);
  throw error;
}
