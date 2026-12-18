import { isValidSlug } from "./slug";

/** Parâmetro da página inicial com o slug do setup a copiar ("Montar o meu"). */
export const BASE_PARAM = "base";

const PROBE_ORIGIN = "http://setupscape.invalid";
const SETUP_PATH_PATTERN = /^\/s\/([^/]+)\/?$/;

export function setupPath(slug: string): string {
  return `/s/${slug}`;
}

export function copySetupPath(slug: string): string {
  return `/?${new URLSearchParams({ [BASE_PARAM]: slug }).toString()}`;
}

/** O slug de um caminho `/s/<slug>` já limpo por `sanitizeReturnTo`, ou null. */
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
