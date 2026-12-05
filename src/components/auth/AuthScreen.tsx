import type { ReactNode } from "react";
import styles from "./AuthForm.module.css";

interface AuthScreenProps {
  /** Id do título (h1) que dá nome à região. */
  titleId: string;
  /** Id da frase que descreve a região, se houver. */
  leadId?: string;
  children: ReactNode;
}

/**
 * /entrar e /entrar/confirmar: o mesmo diálogo do login, aberto em tela
 * cheia sobre o fundo da janela com a vinheta do palco, e não um cartão.
 */
export function AuthScreen({ titleId, leadId, children }: AuthScreenProps) {
  return (
    <main className={styles.screen}>
      <section
        aria-labelledby={titleId}
        aria-describedby={leadId}
        className={`${styles.surface} ${styles.sheet}`}
      >
        {children}
      </section>
    </main>
  );
}

/** O título (h1) da tela, no tamanho do título do diálogo. */
export function AuthTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h1 id={id} className={styles.title}>
      {children}
    </h1>
  );
}
