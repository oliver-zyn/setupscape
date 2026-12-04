/** Usada em desenvolvimento quando APP_URL não está definida. */
export const DEV_APP_URL = "http://localhost:3000";

export class AppUrlError extends Error {
  override name = "AppUrlError";
}

/**
 * Origem pública do site (`https://exemplo.com`, sem barra no fim), lida de
 * APP_URL, para montar links absolutos como o do e-mail de login. Sem
 * APP_URL: em desenvolvimento, http://localhost:3000; em produção, lança,
 * porque um link de login com o endereço errado não funcionaria. Caminho,
 * busca e âncora de APP_URL são ignorados (o site não usa basePath).
 */
export function resolveAppUrl(env: Readonly<Record<string, string | undefined>>): string {
  const raw = env.APP_URL?.trim();
  if (!raw) {
    if (env.NODE_ENV === "production") {
      throw new AppUrlError(
        "APP_URL não definida: em produção, defina a URL pública do site (ex.: https://setupscape.example)",
      );
    }
    return DEV_APP_URL;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AppUrlError(`APP_URL inválida: ${raw}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new AppUrlError(`APP_URL precisa começar com http:// ou https://; recebido: ${raw}`);
  }
  return url.origin;
}

/**
 * APP_URL para a `metadataBase` do site, ou null quando ela falta em produção
 * ou é inválida: a prévia dos links perde o endereço certo, mas as páginas
 * continuam abrindo.
 */
export function appUrlForMetadata(env: Readonly<Record<string, string | undefined>>): string | null {
  try {
    return resolveAppUrl(env);
  } catch (error) {
    if (error instanceof AppUrlError) return null;
    throw error;
  }
}
