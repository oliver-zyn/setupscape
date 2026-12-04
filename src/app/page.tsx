import { SceneWorkspace } from "@/components/scene/SceneWorkspace";
import { createEmptyScene } from "@/lib/scene/schema";
import { SITE_NAME } from "@/lib/site";
import styles from "./page.module.css";

export default function HomePage() {
  return (
    <main className={styles.main}>
      <h1 className={styles.visuallyHidden}>{SITE_NAME}</h1>
      <SceneWorkspace scene={createEmptyScene()} />
    </main>
  );
}
