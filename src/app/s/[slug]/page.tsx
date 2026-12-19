import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CopyPartsButton } from "@/components/parts/CopyPartsButton";
import { PartsList } from "@/components/parts/PartsList";
import { SetupPageShell } from "@/components/setup-page/SetupPageShell";
import { ShareActions } from "@/components/share/ShareActions";
import { ShareCardProvider } from "@/components/share/ShareCardProvider";
import { loadModelManifest } from "@/lib/models/manifest.server";
import { buildPartsList, partsCount, partsListAsText } from "@/lib/parts/parts-list";
import { setupPath } from "@/lib/setups/share-path";
import { sharedSetupHeading, sharedSetupMetadata } from "@/lib/share-card/metadata";
import { shortSetupLink } from "@/lib/share-card/short-link";
import { getPublicOrigin, getSharedSetup } from "./shared-setup-request";

/** Sem galeria pública, mas com a prévia grande nas redes; o título do setup vira o da página e o da prévia. */
export async function generateMetadata({ params }: PageProps<"/s/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const [data, origin] = await Promise.all([getSharedSetup(slug), getPublicOrigin()]);
  return sharedSetupMetadata({ slug, title: data?.setup.titulo ?? null, origin });
}

/** Link público do setup, só leitura. Os links vêm da origem pública (APP_URL), nunca da barra do navegador. */
export default async function SharedSetupPage({ params }: PageProps<"/s/[slug]">) {
  const { slug } = await params;
  const data = await getSharedSetup(slug);
  if (data === null) notFound();

  const { setup } = data;
  const [manifest, origin] = await Promise.all([loadModelManifest(), getPublicOrigin()]);
  const groups = buildPartsList(setup.cena);

  return (
    <ShareCardProvider>
      <SetupPageShell
        heading={sharedSetupHeading(setup.titulo)}
        actions={
          <ShareActions
            slug={setup.slug}
            href={new URL(setupPath(setup.slug), origin).href}
            card={{ title: setup.titulo, link: shortSetupLink(origin, setup.slug) }}
          />
        }
        panelTools={<CopyPartsButton text={partsListAsText(groups)} />}
        panel={<PartsList groups={groups} />}
        partsCount={partsCount(groups)}
        scene={{ slug: setup.slug, scene: setup.cena, manifest }}
      />
    </ShareCardProvider>
  );
}
