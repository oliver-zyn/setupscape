import Link from "next/link";
import shareStyles from "@/components/share/share.module.css";
import styles from "./page.module.css";

/** Slug que não existe, inválido ou de setup sem conta que passou dos 7 dias. */
export default function SharedSetupNotFound() {
  return (
    <main className={styles.notFound}>
      <section className={styles.card} aria-labelledby="setup-not-found-title">
        <h1 id="setup-not-found-title" className={styles.cardTitle}>
          Este setup não existe ou o link expirou
        </h1>
        <p className={styles.lead}>
          Links de setups salvos sem conta valem por 7 dias. Com conta, o link fica salvo.
        </p>
        <Link href="/" className={shareStyles.primaryButton}>
          Montar um setup
        </Link>
      </section>
    </main>
  );
}
