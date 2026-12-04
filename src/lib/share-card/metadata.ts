import type { Metadata } from "next";
import { setupPath } from "@/lib/setups/share-path";
import { isValidSlug } from "@/lib/setups/slug";
import { SITE_NAME } from "@/lib/site";

export const SHARED_SETUP_TITLE = "Setup compartilhado";
export const SHARED_SETUP_DESCRIPTION =
  "Veja este setup em 3D, com a lista das peças, e monte o seu no Setupscape.";

/** O título do setup, se a pessoa deu um; senão, "Setup compartilhado". */
export function sharedSetupHeading(title: string | null): string {
  return title ?? SHARED_SETUP_TITLE;
}

export interface SharedSetupMetadataInput {
  slug: string;
  /** Título dado ao salvar; null sem título ou quando o setup não existe. */
  title: string | null;
  /** Origem pública do site (veja `resolvePublicOrigin`), nunca localhost em produção. */
  origin: string;
}

/**
 * Metadata do link público `/s/[slug]`: fora dos buscadores (não há galeria
 * pública) e com a prévia grande nas redes e mensagens. A imagem vem do
 * `opengraph-image.tsx` da rota e o card do X a herda do Open Graph. A
 * `metadataBase` vem da origem pública (APP_URL), a mesma do card e do
 * "Copiar link", e vale para og:url e og:image.
 */
export function sharedSetupMetadata({ slug, title, origin }: SharedSetupMetadataInput): Metadata {
  const heading = sharedSetupHeading(title);
  return {
    metadataBase: new URL(origin),
    title: heading,
    description: SHARED_SETUP_DESCRIPTION,
    robots: { index: false, follow: false },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "pt_BR",
      title: title === null ? `${SHARED_SETUP_TITLE} no ${SITE_NAME}` : `${title} · ${SITE_NAME}`,
      description: SHARED_SETUP_DESCRIPTION,
      ...(isValidSlug(slug) ? { url: setupPath(slug) } : {}),
    },
    twitter: { card: "summary_large_image" },
  };
}
