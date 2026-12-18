import Link from "next/link";
import { SITE_NAME } from "@/lib/site";
import styles from "./Wordmark.module.css";

/** A marca, link para o início, com o filete de LED na cor da zona; o nome acessível é "Setupscape". */
export function Wordmark() {
  return (
    <Link href="/" className={styles.wordmark} aria-label={SITE_NAME}>
      <WordmarkName />
    </Link>
  );
}

interface WordmarkNameProps {
  /** No palco, enquanto a cena carrega: maior, com o filete pulsando (parado com menos movimento). */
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
