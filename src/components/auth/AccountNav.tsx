import { signOutAction } from "@/app/entrar/actions";
import { Button } from "@/components/ui/Button";
import { getCurrentUser } from "@/lib/auth/current-user";
import styles from "./AccountNav.module.css";
import { LoginDialog } from "./LoginDialog";

/**
 * A conta no cabeçalho, lida no servidor: o e-mail e "Sair", ou o "Entrar"
 * que abre o diálogo de login (e volta para a página atual).
 */
export async function AccountNav() {
  const user = await getCurrentUser();

  // Sem Suspense em volta: o HTML do servidor já sai com o link e o retorno
  // certos, e sem JavaScript é ele que vale (todas as rotas são dinâmicas,
  // pelo cookie do tema, então nada é pré-renderizado).
  if (user === null) return <LoginDialog navClassName={styles.account} />;

  return (
    <nav aria-label="Conta" className={styles.account}>
      <span className={styles.email} title={user.email}>
        <span className={styles.visuallyHidden}>Conectado como </span>
        {user.email}
      </span>
      <form action={signOutAction}>
        <Button type="submit" variant="ghost">
          Sair
        </Button>
      </form>
    </nav>
  );
}
