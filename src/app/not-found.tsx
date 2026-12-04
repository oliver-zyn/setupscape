import type { Metadata } from "next";
import { SiteHeader } from "@/components/auth/SiteHeader";
import { ButtonLink } from "@/components/ui/Button";
import { SiteFooter } from "@/components/ui/SiteFooter";
import styles from "./not-found.module.css";

export const metadata: Metadata = {
  title: "Página não encontrada",
};

/** Endereço que não existe no site (o `/s/[slug]` tem a 404 própria). */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className={styles.main}>
        <section className={styles.card} aria-labelledby="not-found-title">
          <h1 id="not-found-title" className={styles.title}>
            Página não encontrada
          </h1>
          <p className={styles.lead}>
            O endereço pode estar errado ou a página saiu do ar. Que tal montar um setup?
          </p>
          <ButtonLink href="/" variant="primary">
            Ir para a página inicial
          </ButtonLink>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
