import Link from "next/link";
import { copySetupPath, setupPath } from "@/lib/setups/share-path";
import { CopyLinkButton } from "./CopyLinkButton";
import styles from "./share.module.css";

/** Copiar o link público e abrir uma cópia do setup no editor. */
export function ShareActions({ slug }: { slug: string }) {
  return (
    <div className={styles.card}>
      <div className={styles.actions}>
        <Link href={copySetupPath(slug)} className={styles.primaryButton}>
          Montar o meu
        </Link>
        <CopyLinkButton path={setupPath(slug)} />
      </div>
      <p className={styles.hint}>
        &ldquo;Montar o meu&rdquo; abre uma cópia deste setup no editor. O original não muda.
      </p>
    </div>
  );
}
