import { SiteHeader } from "@/components/auth/SiteHeader";
import { ButtonLink } from "@/components/ui/Button";
import { SiteFooter } from "@/components/ui/SiteFooter";
import styles from "./page.module.css";

/** Slug que não existe, inválido ou de setup sem conta que passou dos 7 dias. */
export default function SharedSetupNotFound() {
  return (
    <>
      <SiteHeader />
      <main className={styles.notFound}>
        <div className={styles.notFoundBody}>
          <h1 className={styles.notFoundTitle}>Este setup não existe ou o link expirou</h1>
          <p className={styles.lead}>
            Links de setups salvos sem conta valem por 7 dias. Com conta, o link fica salvo.
          </p>
          <ButtonLink href="/" variant="primary">
            Montar um setup
          </ButtonLink>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
