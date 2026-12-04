import { isValidSlug } from "./slug";

/** Parâmetro da página inicial com o slug do setup a copiar ("Montar o meu"). */
export const BASE_PARAM = "base";

const PROBE_ORIGIN = "http://setupscape.invalid";
const SETUP_PATH_PATTERN = /^\/s\/([^/]+)\/?$/;

/** Caminho do link público do setup. */
export function setupPath(slug: string): string {
  return `/s/${slug}`;
}

/** Página inicial com a cópia do setup aberta no editor. */
export function copySetupPath(slug: string): string {
  return `/?${new URLSearchParams({ [BASE_PARAM]: slug }).toString()}`;
}

/**
 * O slug de um caminho `/s/<slug>` (com busca ou âncora, se houver), ou null
 * se o caminho é de outra página ou o slug não tem o formato certo. Espera um
 * caminho já limpo por `sanitizeReturnTo`.
 */
export function slugFromSetupPath(value: string | null | undefined): string | null {
  if (!value?.startsWith("/") || value.startsWith("//")) return null;
  let pathname: string;
  try {
    pathname = new URL(value, PROBE_ORIGIN).pathname;
  } catch {
    return null;
  }
  const slug = SETUP_PATH_PATTERN.exec(pathname)?.[1];
  return slug !== undefined && isValidSlug(slug) ? slug : null;
}
