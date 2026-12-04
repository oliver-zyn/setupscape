import { ButtonLink } from "@/components/ui/Button";
import { copySetupPath } from "@/lib/setups/share-path";
import { CopyLinkButton } from "./CopyLinkButton";
import styles from "./share.module.css";

interface ShareActionsProps {
  slug: string;
  /** Endereço completo do link público, na origem pública (APP_URL). */
  href: string;
}

/** Copiar o link público e abrir uma cópia do setup no editor. */
export function ShareActions({ slug, href }: ShareActionsProps) {
  return (
    <div className={styles.card}>
      <div className={styles.actions}>
        <ButtonLink href={copySetupPath(slug)} variant="primary">
          Montar o meu
        </ButtonLink>
        <CopyLinkButton href={href} />
      </div>
      <p className={styles.hint}>
        &ldquo;Montar o meu&rdquo; abre uma cópia deste setup no editor. O original não muda.
      </p>
    </div>
  );
}
