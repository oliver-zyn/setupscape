import { CATALOG_ATTRIBUTION } from "@/lib/site";
import styles from "./SiteFooter.module.css";

export function SiteFooter() {
  const { source, license } = CATALOG_ATTRIBUTION;

  return (
    <footer className={styles.footer}>
      <p>
        Dados de peças:{" "}
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          {source.name}
        </a>
        , licença{" "}
        <a href={license.url} target="_blank" rel="noopener noreferrer">
          {license.name}
        </a>
      </p>
    </footer>
  );
}
