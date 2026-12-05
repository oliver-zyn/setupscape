import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { AccountNav } from "@/components/auth/AccountNav";
import { CopyPartsButton } from "@/components/parts/CopyPartsButton";
import { PartsList } from "@/components/parts/PartsList";
import { SetupPageShell } from "@/components/setup-page/SetupPageShell";
import { ExpirationNotice, type ClaimMode } from "@/components/share/ExpirationNotice";
import { ShareActions } from "@/components/share/ShareActions";
import { ShareCardProvider } from "@/components/share/ShareCardProvider";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loginHref } from "@/lib/auth/return-to";
import { loadModelManifest } from "@/lib/models/manifest.server";
import { buildPartsList, partsListAsText } from "@/lib/parts/parts-list";
import { readEditSecret } from "@/lib/setups/edit-cookie";
import { expirationLabel } from "@/lib/setups/expiration-label";
import { setupPath } from "@/lib/setups/share-path";
import { withoutUnavailableParts } from "@/lib/setups/shared-setup";
import { cardParts } from "@/lib/share-card/card-parts";
import { sharedSetupHeading, sharedSetupMetadata } from "@/lib/share-card/metadata";
import { shortSetupLink } from "@/lib/share-card/short-link";
import { PANELS_COOKIE_NAME, parsePanelsState } from "@/lib/ui/panels";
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
 * Link público do setup, só leitura e sem login, no palco inteiro como o
 * editor. Só `PublicSetup` e `PublicProduct` vão para o navegador; o segredo
 * de edição fica no cookie httpOnly e aqui só se confere se ele existe. O
 * link do card e do "Copiar link" vem da origem pública (APP_URL), nunca da
 * barra do navegador. No computador, o painel à mostra ou escondido vem do
 * cookie do editor, para a primeira pintura sair certa; no celular, a gaveta
 * sempre começa recolhida, sem cookie.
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
  const savedHere = readEditSecret(jar, setup.slug, process.env) !== null;
  const claimMode: ClaimMode =
    setup.expira_em === null || !savedHere ? "none" : user ? "button" : "login";

  return (
    <ShareCardProvider>
      <SetupPageShell
        initialPanels={parsePanelsState(jar.get(PANELS_COOKIE_NAME)?.value)}
        account={<AccountNav />}
        heading={sharedSetupHeading(setup.titulo)}
        notice={
          <ExpirationNotice
            expiresLabel={expiresLabel}
            claimMode={claimMode}
            loginHref={loginHref(setupPath(setup.slug))}
            claimAction={claimSetupAction.bind(null, setup.slug)}
          />
        }
        actions={
          <ShareActions
            slug={setup.slug}
            href={new URL(setupPath(setup.slug), origin).href}
            card={{
              title: setup.titulo,
              link: shortSetupLink(origin, setup.slug),
              parts: cardParts(setup.cena, lookup),
            }}
          />
        }
        panelTools={groups.length > 0 && <CopyPartsButton text={partsListAsText(groups)} />}
        panel={
          <>
            <PartsList groups={groups} />
            {missingProductIds.length > 0 && (
              <p className={styles.missing}>{missingPartsText(missingProductIds.length)}</p>
            )}
          </>
        }
        scene={{ slug: setup.slug, scene: setup.cena, products, manifest }}
      />
    </ShareCardProvider>
  );
}

function missingPartsText(count: number): string {
  return count === 1
    ? "1 peça deste setup não está mais no catálogo e ficou de fora."
    : `${count} peças deste setup não estão mais no catálogo e ficaram de fora.`;
}
