import { SceneWorkspace } from "@/components/scene/SceneWorkspace";
import { loadModelManifest } from "@/lib/models/manifest.server";
import { createEmptyScene } from "@/lib/scene/schema";
import { SITE_NAME } from "@/lib/site";
import styles from "./page.module.css";

export default async function HomePage() {
  const manifest = await loadModelManifest();
  return (
    <main className={styles.main}>
      <h1 className={styles.visuallyHidden}>{SITE_NAME}</h1>
      <SceneWorkspace scene={createEmptyScene()} manifest={manifest} />
    </main>
  );
}
