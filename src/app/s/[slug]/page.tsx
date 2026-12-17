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
import { cardParts } from "@/lib/share-card/card-parts";
import { sharedSetupHeading, sharedSetupMetadata } from "@/lib/share-card/metadata";
import { shortSetupLink } from "@/lib/share-card/short-link";
import { claimSetupAction } from "../actions";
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
 * editor. Só o `PublicSetup` vai para o navegador; o segredo
 * de edição fica no cookie httpOnly e aqui só se confere se ele existe. O
 * link do card e do "Copiar link" vem da origem pública (APP_URL), nunca da
 * barra do navegador. O painel começa à mostra no computador e a gaveta,
 * recolhida no celular; a cena abre na luz do setup.
 */
export default async function SharedSetupPage({ params }: PageProps<"/s/[slug]">) {
  const { slug } = await params;
  const data = await getSharedSetup(slug);
  if (data === null) notFound();

  const { setup } = data;
  const [manifest, user, jar, origin] = await Promise.all([
    loadModelManifest(),
    getCurrentUser(),
    cookies(),
    getPublicOrigin(),
  ]);
  const groups = buildPartsList(setup.cena);
  const expiresLabel = expirationLabel(setup.expira_em);
  const savedHere = readEditSecret(jar, setup.slug, process.env) !== null;
  const claimMode: ClaimMode =
    setup.expira_em === null || !savedHere ? "none" : user ? "button" : "login";

  return (
    <ShareCardProvider>
      <SetupPageShell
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
              parts: cardParts(setup.cena),
            }}
          />
        }
        panelTools={groups.length > 0 && <CopyPartsButton text={partsListAsText(groups)} />}
        panel={<PartsList groups={groups} />}
        scene={{ slug: setup.slug, scene: setup.cena, manifest }}
      />
    </ShareCardProvider>
  );
}
