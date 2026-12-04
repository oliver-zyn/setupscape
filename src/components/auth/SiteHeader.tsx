import Link from "next/link";
import { signOutAction } from "@/app/entrar/actions";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { getCurrentUser } from "@/lib/auth/current-user";
import { SITE_NAME } from "@/lib/site";
import styles from "./SiteHeader.module.css";

/** Nome do site, o botão de tema e a conta: "Entrar", ou o e-mail e "Sair". */
export async function SiteHeader() {
  const user = await getCurrentUser();

  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand}>
        {SITE_NAME}
      </Link>
      <div className={styles.tools}>
        <ThemeToggle />
        <nav aria-label="Conta" className={styles.account}>
          {user ? (
            <>
              <span className={styles.email} title={user.email}>
                <span className={styles.visuallyHidden}>Conectado como </span>
                {user.email}
              </span>
              <form action={signOutAction}>
                <button type="submit" className={styles.button}>
                  Sair
                </button>
              </form>
            </>
          ) : (
            <Link href="/entrar" className={styles.button}>
              Entrar
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
