import Link from "next/link";
import { SITE_NAME } from "@/lib/site";
import styles from "./Wordmark.module.css";

/**
 * A marca, que é o link para o início: "setupscape" em minúsculas, larga,
 * pesada e inclinada, com o filete de LED na cor da zona logo abaixo (a fita
 * de LED sob a mesa). O nome acessível continua "Setupscape".
 */
export function Wordmark() {
  return (
    <Link href="/" className={styles.wordmark} aria-label={SITE_NAME}>
      <WordmarkName />
    </Link>
  );
}

interface WordmarkNameProps {
  /**
   * No palco, enquanto a cena carrega: maior, com o filete pulsando (parado
   * com menos movimento e na qualidade Baixa).
   */
  loading?: boolean;
}

/** O desenho da marca: o nome inclinado e o filete de LED embaixo. */
export function WordmarkName({ loading = false }: WordmarkNameProps) {
  return (
    <span className={styles.name} data-carregando={loading || undefined}>
      {SITE_NAME.toLowerCase()}
      <span className={styles.led} aria-hidden="true" />
    </span>
  );
}
