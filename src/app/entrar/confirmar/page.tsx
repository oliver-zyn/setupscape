import type { Metadata } from "next";
import { ConfirmLoginForm } from "@/components/auth/ConfirmLoginForm";
import { ExpiredLinkNotice } from "@/components/auth/ExpiredLinkNotice";
import { isTokenFormat } from "@/lib/auth/token";
import styles from "../page.module.css";

export const metadata: Metadata = {
  title: "Confirmar acesso",
  // O token está na URL: não vazar no Referer nem indexar.
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function ConfirmLoginPage({ searchParams }: PageProps<"/entrar/confirmar">) {
  const value = (await searchParams).token;
  const token = Array.isArray(value) ? value[0] : value;

  return (
    <main className={styles.main}>
      <section className={styles.card} aria-labelledby="confirm-title">
        <h1 id="confirm-title" className={styles.title}>
          Confirmar acesso
        </h1>
        {isTokenFormat(token) ? <ConfirmLoginForm token={token} /> : <ExpiredLinkNotice />}
      </section>
    </main>
  );
}
