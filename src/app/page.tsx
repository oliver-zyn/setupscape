import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
import styles from "./page.module.css";

export default function HomePage() {
  return (
    <main className={styles.main}>
      <h1 className={styles.title}>{SITE_NAME}</h1>
      <p className={styles.description}>{SITE_DESCRIPTION}</p>
    </main>
  );
}
