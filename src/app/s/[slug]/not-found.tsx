import { SiteHeader } from "@/components/ui/SiteHeader";
import { ButtonLink } from "@/components/ui/Button";
import styles from "./page.module.css";

/** Slug que não existe, inválido ou de um setup gravado numa versão antiga do site. */
export default function SharedSetupNotFound() {
  return (
    <>
      <SiteHeader />
      <main className={styles.notFound}>
        <div className={styles.notFoundBody}>
          <h1 className={styles.notFoundTitle}>Este setup não existe</h1>
          <p className={styles.lead}>Confira se o link chegou inteiro. Enquanto isso, que tal montar o seu?</p>
          <ButtonLink href="/" variant="primary">
            Montar um setup
          </ButtonLink>
        </div>
      </main>
    </>
  );
}
