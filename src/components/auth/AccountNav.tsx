import Link from "next/link";
import { signOutAction } from "@/app/entrar/actions";
import { getCurrentUser } from "@/lib/auth/current-user";
import styles from "./AccountNav.module.css";

/** A conta no cabeçalho: "Entrar", ou o e-mail e "Sair". Lida no servidor. */
export async function AccountNav() {
  const user = await getCurrentUser();

  return (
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
  );
}
