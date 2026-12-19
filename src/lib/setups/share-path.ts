/** Parâmetro da página inicial com o slug do setup a copiar ("Montar o meu"). */
export const BASE_PARAM = "base";

export function setupPath(slug: string): string {
  return `/s/${slug}`;
}

export function copySetupPath(slug: string): string {
  return `/?${new URLSearchParams({ [BASE_PARAM]: slug }).toString()}`;
}
