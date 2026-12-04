import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { PartsList } from "@/components/parts/PartsList";
import { ExpirationNotice, type ClaimMode } from "@/components/share/ExpirationNotice";
import { ShareActions } from "@/components/share/ShareActions";
import { SharedSetupScene } from "@/components/share/SharedSetupScene";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loginHref } from "@/lib/auth/return-to";
import { loadModelManifest } from "@/lib/models/manifest.server";
import { buildPartsList } from "@/lib/parts/parts-list";
import { getCatalogRepository, getSetupRepository } from "@/lib/server/repositories";
import { readEditSecret } from "@/lib/setups/edit-cookie";
import { expirationLabel } from "@/lib/setups/expiration-label";
import { setupPath } from "@/lib/setups/share-path";
import { loadSharedSetup, withoutUnavailableParts } from "@/lib/setups/shared-setup";
import { claimSetupAction } from "../actions";
import styles from "./page.module.css";

/** Sem galeria pública: os links circulam só por quem os recebe. */
export const metadata: Metadata = {
  title: "Setup compartilhado",
  robots: { index: false, follow: false },
};

/**
 * Link público do setup, só leitura e sem login. Só `PublicSetup` e
 * `PublicProduct` vão para o navegador; o segredo de edição fica no cookie
 * httpOnly e aqui só se confere se ele existe.
 */
export default async function SharedSetupPage({ params }: PageProps<"/s/[slug]">) {
  const { slug } = await params;
  const data = await loadSharedSetup(slug, {
    setups: getSetupRepository(),
    catalog: getCatalogRepository(),
  });
  if (data === null) notFound();

  const { setup, products, missingProductIds } = data;
  const [manifest, user, jar] = await Promise.all([
    loadModelManifest(),
    getCurrentUser(),
    cookies(),
  ]);
  const byId = new Map(products.map((product) => [product.id, product]));
  const groups = withoutUnavailableParts(buildPartsList(setup.cena, (id) => byId.get(id)));
  const expiresLabel = expirationLabel(setup.expira_em);
  const savedHere = readEditSecret(jar, setup.slug) !== null;
  const claimMode: ClaimMode =
    setup.expira_em === null || !savedHere ? "none" : user ? "button" : "login";

  return (
    <main className={styles.main}>
      <h1 className={styles.title}>Setup compartilhado</h1>
      <div className={styles.layout}>
        <SharedSetupScene
          slug={setup.slug}
          scene={setup.cena}
          products={products}
          manifest={manifest}
        />
        <div className={styles.side}>
          <ExpirationNotice
            expiresLabel={expiresLabel}
            claimMode={claimMode}
            loginHref={loginHref(setupPath(setup.slug))}
            claimAction={claimSetupAction.bind(null, setup.slug)}
          />
          <ShareActions slug={setup.slug} />
          <PartsList groups={groups} copyable />
          {missingProductIds.length > 0 && (
            <p className={styles.missing}>{missingPartsText(missingProductIds.length)}</p>
          )}
        </div>
      </div>
    </main>
  );
}

function missingPartsText(count: number): string {
  return count === 1
    ? "1 peça deste setup não está mais no catálogo e ficou de fora."
    : `${count} peças deste setup não estão mais no catálogo e ficaram de fora.`;
}
