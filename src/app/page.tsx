import { cookies } from "next/headers";
import { AccountNav } from "@/components/auth/AccountNav";
import { SceneWorkspace } from "@/components/scene/SceneWorkspace";
import { getCurrentUser } from "@/lib/auth/current-user";
import { opensGalleryOnArrival } from "@/lib/editor/first-visit";
import { loadModelManifest } from "@/lib/models/manifest.server";
import { EDITOR_PRESETS } from "@/lib/presets/presets";
import { getSetupRepository } from "@/lib/server/repositories";
import { hasEditCookies } from "@/lib/setups/edit-cookie";
import { BASE_PARAM } from "@/lib/setups/share-path";
import { loadBaseScene } from "@/lib/setups/shared-setup";

/**
 * O editor. Com `?base=<slug>` ("Montar o meu" no link público), abre com uma
 * cópia da cena desse setup; salvar sempre cria um setup novo. Na primeira
 * visita (editor vazio, nada salvo neste navegador nem na conta), a galeria
 * de setups prontos abre sozinha.
 */
export default async function HomePage({ searchParams }: PageProps<"/">) {
  const base = (await searchParams)[BASE_PARAM];
  const [manifest, user, start, cookieStore] = await Promise.all([
    loadModelManifest(),
    getCurrentUser(),
    loadBaseScene(base, getSetupRepository),
    cookies(),
  ]);
  const savedHere = hasEditCookies(
    cookieStore.getAll().map((cookie) => cookie.name),
    process.env,
  );
  const sceneHasItems = start.scene.itens.length > 0;
  // Só consulta a conta quando a resposta ainda decide alguma coisa.
  const mayOpen = opensGalleryOnArrival({
    baseStatus: start.status,
    sceneHasItems,
    savedHere,
    savedInAccount: false,
  });
  const savedInAccount = mayOpen && user !== null ? await hasSavedSetups(user.id) : false;

  return (
    <SceneWorkspace
      key={start.status === "copied" ? start.slug : start.status}
      scene={start.scene}
      manifest={manifest}
      signedIn={user !== null}
      baseStatus={start.status}
      account={<AccountNav />}
      presets={EDITOR_PRESETS}
      galleryOnArrival={mayOpen && !savedInAccount}
    />
  );
}

/**
 * Se a conta já tem algum setup salvo: só decide se a galeria abre sozinha.
 * Uma falha do repositório não derruba o editor; na dúvida, a galeria não abre.
 */
async function hasSavedSetups(ownerId: string): Promise<boolean> {
  try {
    return (await getSetupRepository().listByOwner(ownerId, { limite: 1 })).total > 0;
  } catch (error) {
    console.error("[setups] não deu para ver os setups da conta; a galeria não abre sozinha", error);
    return true;
  }
}
