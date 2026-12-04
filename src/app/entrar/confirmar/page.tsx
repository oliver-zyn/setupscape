import type { Metadata } from "next";
import { ConfirmLoginForm } from "@/components/auth/ConfirmLoginForm";
import { ExpiredLinkNotice } from "@/components/auth/ExpiredLinkNotice";
import { getLoginTokenRepository } from "@/lib/server/repositories";
import styles from "../page.module.css";
import { loadConfirmPageData } from "./confirm-page-data";

export const metadata: Metadata = {
  title: "Confirmar acesso",
  // O token está na URL: não vazar no Referer nem indexar.
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function ConfirmLoginPage({ searchParams }: PageProps<"/entrar/confirmar">) {
  const data = await loadConfirmPageData((await searchParams).token, getLoginTokenRepository());

  return (
    <main className={styles.main}>
      <section className={styles.card} aria-labelledby="confirm-title">
        <h1 id="confirm-title" className={styles.title}>
          Confirmar acesso
        </h1>
        {data.status === "ready" ? (
          <ConfirmLoginForm token={data.token} maskedEmail={data.maskedEmail} />
        ) : (
          <ExpiredLinkNotice />
        )}
      </section>
    </main>
  );
}
