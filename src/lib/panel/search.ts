import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { MAX_SEARCH_TEXT_LENGTH } from "@/lib/catalog/repository";

/** Espera depois da última tecla antes de buscar. */
export const SEARCH_DEBOUNCE_MS = 250;

const countFormat = new Intl.NumberFormat("pt-BR");

/**
 * Texto que vai para a API: sem espaços nas pontas nem repetidos e no
 * limite da busca. Textos que dão a mesma busca viram o mesmo texto e não
 * disparam outro pedido.
 */
export function normalizeSearchText(text: string): string {
  return text.slice(0, MAX_SEARCH_TEXT_LENGTH).trim().replace(/\s+/gu, " ");
}

/** Chave de uma busca (categoria + texto normalizado). */
export function searchKey(categoria: CategoryId, texto: string): string {
  return `${categoria}:${normalizeSearchText(texto)}`;
}

/** Junta a página seguinte, sem repetir peça que já está na lista. */
export function appendPage(
  current: readonly PublicProduct[],
  page: readonly PublicProduct[],
): PublicProduct[] {
  const seen = new Set(current.map((product) => product.id));
  return [...current, ...page.filter((product) => !seen.has(product.id))];
}

/**
 * "Mostrando 20 de 1.523 resultados", "1 resultado encontrado" etc. Conta
 * resultados, não peças: um resultado junta as variantes de um mesmo modelo.
 */
export function describeResults(shown: number, total: number): string {
  if (total === 0) return "Nenhum resultado encontrado.";
  if (shown >= total) {
    return total === 1
      ? "1 resultado encontrado."
      : `${countFormat.format(total)} resultados encontrados.`;
  }
  return `Mostrando ${countFormat.format(shown)} de ${countFormat.format(total)} resultados.`;
}
