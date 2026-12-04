import { signOutAction } from "@/app/entrar/actions";
import { Button, ButtonLink } from "@/components/ui/Button";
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
            <Button type="submit" variant="ghost">
              Sair
            </Button>
          </form>
        </>
      ) : (
        <ButtonLink href="/entrar" variant="ghost">
          Entrar
        </ButtonLink>
      )}
    </nav>
  );
}
