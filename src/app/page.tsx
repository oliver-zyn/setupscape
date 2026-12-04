import { SceneWorkspace } from "@/components/scene/SceneWorkspace";
import { BaseSceneNotice } from "@/components/share/BaseSceneNotice";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadModelManifest } from "@/lib/models/manifest.server";
import { getSetupRepository } from "@/lib/server/repositories";
import { BASE_PARAM } from "@/lib/setups/share-path";
import { loadBaseScene } from "@/lib/setups/shared-setup";
import { SITE_NAME } from "@/lib/site";
import styles from "./page.module.css";

/**
 * O editor. Com `?base=<slug>` ("Montar o meu" no link público), abre com uma
 * cópia da cena desse setup; salvar sempre cria um setup novo.
 */
export default async function HomePage({ searchParams }: PageProps<"/">) {
  const base = (await searchParams)[BASE_PARAM];
  const [manifest, user, start] = await Promise.all([
    loadModelManifest(),
    getCurrentUser(),
    loadBaseScene(base, getSetupRepository),
  ]);

  return (
    <main className={styles.main}>
      <h1 className={styles.visuallyHidden}>{SITE_NAME}</h1>
      <BaseSceneNotice status={start.status} />
      <SceneWorkspace
        key={start.status === "copied" ? start.slug : start.status}
        scene={start.scene}
        manifest={manifest}
        signedIn={user !== null}
      />
    </main>
  );
}
