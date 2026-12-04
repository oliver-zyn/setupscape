/**
 * Inteiro dentro de [min, max]; `undefined` ou valor não finito viram `fallback`.
 * Regra comum da paginação do catálogo e da lista de setups.
 */
export function clampInteger(
  value: number | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}
