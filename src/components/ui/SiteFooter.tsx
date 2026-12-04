import type { Ref } from "react";
import { CATALOG_ATTRIBUTION } from "@/lib/site";
import styles from "./SiteFooter.module.css";

interface SiteFooterProps {
  /** Posição dada por quem usa (no editor, na base do palco). */
  className?: string;
  ref?: Ref<HTMLElement>;
}

/** Atribuição da base de peças (ODC-By, exigência da licença): uma linha, sempre visível. */
export function SiteFooter({ className, ref }: SiteFooterProps) {
  const { source, license } = CATALOG_ATTRIBUTION;

  return (
    <footer ref={ref} className={className ? `${styles.footer} ${className}` : styles.footer}>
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
