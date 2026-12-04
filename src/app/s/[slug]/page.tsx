import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { PartsList } from "@/components/parts/PartsList";
import { ExpirationNotice, type ClaimMode } from "@/components/share/ExpirationNotice";
import { ShareActions } from "@/components/share/ShareActions";
import { ShareCardButtons } from "@/components/share/ShareCardButtons";
import { ShareCardProvider } from "@/components/share/ShareCardProvider";
import { SharedSetupScene } from "@/components/share/SharedSetupScene";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loginHref } from "@/lib/auth/return-to";
import { loadModelManifest } from "@/lib/models/manifest.server";
import { buildPartsList } from "@/lib/parts/parts-list";
import { readEditSecret } from "@/lib/setups/edit-cookie";
import { expirationLabel } from "@/lib/setups/expiration-label";
import { setupPath } from "@/lib/setups/share-path";
import { withoutUnavailableParts } from "@/lib/setups/shared-setup";
import { cardParts } from "@/lib/share-card/card-parts";
import { sharedSetupHeading, sharedSetupMetadata } from "@/lib/share-card/metadata";
import { shortSetupLink } from "@/lib/share-card/short-link";
import { claimSetupAction } from "../actions";
import styles from "./page.module.css";
import { getPublicOrigin, getSharedSetup } from "./shared-setup-request";

/**
 * Sem galeria pública (os links circulam só por quem os recebe), mas com a
 * prévia grande quando o link é colado numa rede ou conversa. O título do
 * setup, se houver, vira o título da página e da prévia.
 */
export async function generateMetadata({ params }: PageProps<"/s/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const [data, origin] = await Promise.all([getSharedSetup(slug), getPublicOrigin()]);
  return sharedSetupMetadata({ slug, title: data?.setup.titulo ?? null, origin });
}

/**
 * Link público do setup, só leitura e sem login. Só `PublicSetup` e
 * `PublicProduct` vão para o navegador; o segredo de edição fica no cookie
 * httpOnly e aqui só se confere se ele existe. O link do card e do "Copiar
 * link" vem da origem pública (APP_URL), nunca da barra do navegador.
 */
export default async function SharedSetupPage({ params }: PageProps<"/s/[slug]">) {
  const { slug } = await params;
  const data = await getSharedSetup(slug);
  if (data === null) notFound();

  const { setup, products, missingProductIds } = data;
  const [manifest, user, jar, origin] = await Promise.all([
    loadModelManifest(),
    getCurrentUser(),
    cookies(),
    getPublicOrigin(),
  ]);
  const byId = new Map(products.map((product) => [product.id, product]));
  const lookup = (id: string) => byId.get(id);
  const groups = withoutUnavailableParts(buildPartsList(setup.cena, lookup));
  const expiresLabel = expirationLabel(setup.expira_em);
  const savedHere = readEditSecret(jar, setup.slug) !== null;
  const claimMode: ClaimMode =
    setup.expira_em === null || !savedHere ? "none" : user ? "button" : "login";

  return (
    <main className={styles.main}>
      <h1 className={styles.title}>{sharedSetupHeading(setup.titulo)}</h1>
      <ShareCardProvider>
        <div className={styles.layout}>
          <SharedSetupScene
            slug={setup.slug}
            scene={setup.cena}
            products={products}
            manifest={manifest}
          />
          {/* Na tela larga a coluna rola por dentro: focável para rolar pelo teclado. */}
          <div className={styles.side} role="region" aria-label="Detalhes do setup" tabIndex={0}>
            <ExpirationNotice
              expiresLabel={expiresLabel}
              claimMode={claimMode}
              loginHref={loginHref(setupPath(setup.slug))}
              claimAction={claimSetupAction.bind(null, setup.slug)}
            />
            <ShareActions slug={setup.slug} href={new URL(setupPath(setup.slug), origin).href} />
            <ShareCardButtons
              slug={setup.slug}
              title={setup.titulo}
              link={shortSetupLink(origin, setup.slug)}
              parts={cardParts(setup.cena, lookup)}
            />
            <PartsList groups={groups} copyable />
            {missingProductIds.length > 0 && (
              <p className={styles.missing}>{missingPartsText(missingProductIds.length)}</p>
            )}
          </div>
        </div>
      </ShareCardProvider>
    </main>
  );
}

function missingPartsText(count: number): string {
  return count === 1
    ? "1 peça deste setup não está mais no catálogo e ficou de fora."
    : `${count} peças deste setup não estão mais no catálogo e ficaram de fora.`;
}
