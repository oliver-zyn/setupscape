import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginRequestForm } from "@/components/auth/LoginRequestForm";
import { getCurrentUser } from "@/lib/auth/current-user";
import { RETURN_TO_PARAM, sanitizeReturnTo } from "@/lib/auth/return-to";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/entrar">) {
  const value = (await searchParams)[RETURN_TO_PARAM];
  const returnTo = sanitizeReturnTo(Array.isArray(value) ? value[0] : value);
  if (await getCurrentUser()) redirect(returnTo ?? "/");

  return (
    <main className={styles.main}>
      <section className={styles.card} aria-labelledby="login-title">
        <h1 id="login-title" className={styles.title}>
          Entrar
        </h1>
        <p className={styles.lead}>
          Sem senha: mandamos um link de acesso para o seu e-mail. Com conta, seus setups ficam
          salvos e o link não expira.
        </p>
        <LoginRequestForm returnTo={returnTo} />
      </section>
    </main>
  );
}
