export const DEV_APP_URL = "http://localhost:3000";

export class AppUrlError extends Error {
  override name = "AppUrlError";
}

/**
 * Origem pública do site, sem barra no fim, lida de APP_URL. Sem ela: localhost em desenvolvimento; em produção,
 * lança, porque um link compartilhado com o endereço errado não abriria.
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

/** APP_URL para a `metadataBase`, ou null se falta em produção ou é inválida: as páginas abrem mesmo assim. */
export function appUrlForMetadata(env: Readonly<Record<string, string | undefined>>): string | null {
  try {
    return resolveAppUrl(env);
  } catch (error) {
    if (error instanceof AppUrlError) return null;
    throw error;
  }
}
