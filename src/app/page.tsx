import { cookies } from "next/headers";
import { AccountNav } from "@/components/auth/AccountNav";
import { SceneWorkspace } from "@/components/scene/SceneWorkspace";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadModelManifest } from "@/lib/models/manifest.server";
import { EDITOR_PRESETS } from "@/lib/presets/presets";
import { getSetupRepository } from "@/lib/server/repositories";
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
  const [manifest, user, start, cookieStore] = await Promise.all([
    loadModelManifest(),
    getCurrentUser(),
    loadBaseScene(base, getSetupRepository),
    cookies(),
  ]);
  // Os modelos só servem ao editor vazio: com peças na cena, não vão para o navegador.
  const presets = start.scene.itens.length === 0 ? EDITOR_PRESETS : [];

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
