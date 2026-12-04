import type { Metadata } from "next";
import { AppUrlError, resolveAppUrl } from "@/lib/auth/app-url";
import { setupPath } from "@/lib/setups/share-path";
import { isValidSlug } from "@/lib/setups/slug";
import { SITE_NAME } from "@/lib/site";

export const SHARED_SETUP_TITLE = "Setup compartilhado";
export const SHARED_SETUP_DESCRIPTION =
  "Veja este setup em 3D, com a lista das peças, e monte o seu no Setupscape.";

/**
 * Metadata do link público `/s/[slug]`: fora dos buscadores (não há galeria
 * pública) e com a prévia grande nas redes e mensagens. A imagem vem do
 * `opengraph-image.tsx` da rota e o card do X a herda do Open Graph.
 * `appUrl` (APP_URL) é a base dos endereços absolutos; null deixa o Next usar
 * a origem padrão dele.
 */
export function sharedSetupMetadata(slug: string, appUrl: string | null): Metadata {
  return {
    ...(appUrl === null ? {} : { metadataBase: new URL(appUrl) }),
    title: SHARED_SETUP_TITLE,
    description: SHARED_SETUP_DESCRIPTION,
    robots: { index: false, follow: false },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "pt_BR",
      title: `${SHARED_SETUP_TITLE} no ${SITE_NAME}`,
      description: SHARED_SETUP_DESCRIPTION,
      ...(isValidSlug(slug) ? { url: setupPath(slug) } : {}),
    },
    twitter: { card: "summary_large_image" },
  };
}

/**
 * APP_URL para a metadata, ou null quando ela falta em produção ou é
 * inválida: a prévia perde o endereço certo, mas a página continua abrindo.
 */
export function appUrlForMetadata(env: Readonly<Record<string, string | undefined>>): string | null {
  try {
    return resolveAppUrl(env);
  } catch (error) {
    if (error instanceof AppUrlError) return null;
    throw error;
  }
}
