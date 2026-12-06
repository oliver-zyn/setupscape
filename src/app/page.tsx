import { cookies } from "next/headers";
import { AccountNav } from "@/components/auth/AccountNav";
import { SceneWorkspace } from "@/components/scene/SceneWorkspace";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadModelManifest } from "@/lib/models/manifest.server";
import { loadPresets } from "@/lib/presets/presets.server";
import { getCatalogRepository, getSetupRepository } from "@/lib/server/repositories";
import { BASE_PARAM } from "@/lib/setups/share-path";
import { loadBaseScene } from "@/lib/setups/shared-setup";
import { PANELS_COOKIE_NAME, parsePanelsState } from "@/lib/ui/panels";

/**
 * O editor. Com `?base=<slug>` ("Montar o meu" no link público), abre com uma
 * cópia da cena desse setup; salvar sempre cria um setup novo. Painéis
 * escondidos ou à mostra vêm do cookie, para a primeira pintura sair certa.
 */
export default async function HomePage({ searchParams }: PageProps<"/">) {
  const base = (await searchParams)[BASE_PARAM];
  const startLoad = loadBaseScene(base, getSetupRepository);
  // Os modelos só servem ao editor vazio: com peças na cena, nem são carregados.
  const presetsLoad = startLoad.then((loaded) =>
    loaded.scene.itens.length === 0 ? loadPresets(getCatalogRepository()) : [],
  );
  const [manifest, user, start, cookieStore, presets] = await Promise.all([
    loadModelManifest(),
    getCurrentUser(),
    startLoad,
    cookies(),
    presetsLoad,
  ]);

  return (
    <SceneWorkspace
      key={start.status === "copied" ? start.slug : start.status}
      scene={start.scene}
      manifest={manifest}
      signedIn={user !== null}
      initialPanels={parsePanelsState(cookieStore.get(PANELS_COOKIE_NAME)?.value)}
      baseStatus={start.status}
      account={<AccountNav />}
      presets={presets}
    />
  );
}
