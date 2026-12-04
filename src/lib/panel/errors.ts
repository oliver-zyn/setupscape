import { SceneEditError } from "@/lib/scene/edit";
import { CatalogRequestError } from "@/store/catalog-client";

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

/** Primeira letra maiúscula e ponto final. */
function sentence(text: string): string {
  const trimmed = text.trim().replace(/[.!]+$/u, "");
  return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}.`;
}

/**
 * Mensagem de um pedido ao catálogo que falhou (`action`: "buscar as peças").
 * Cancelamento não é erro: devolve `null`.
 */
export function catalogErrorMessage(error: unknown, action: string): string | null {
  if (isAbortError(error)) return null;
  const reason =
    error instanceof CatalogRequestError ? error.message : "o catálogo não respondeu como esperado";
  return sentence(`não foi possível ${action}: ${reason}`);
}

/**
 * Mensagem para o painel quando uma edição da cena é recusada. Só trata
 * `SceneEditError`; outro erro é falha do código e segue adiante.
 */
export function editErrorMessage(error: unknown): string {
  if (error instanceof SceneEditError) return sentence(error.message);
  throw error;
}
