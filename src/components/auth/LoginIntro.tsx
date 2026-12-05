import type { ReactNode } from "react";
import styles from "./AuthForm.module.css";

/** Título do login (diálogo e /entrar): o porquê de entrar, na voz do site. */
export const LOGIN_TITLE = "Entre e guarde a sua mesa";

/** A frase única abaixo do título. */
export const LOGIN_LEAD =
  "Sem senha: mandamos um link para o seu e-mail, e os setups da conta não expiram.";

interface LoginIntroProps {
  /** h2 no diálogo (a página já tem o h1); h1 em /entrar. */
  level: "h1" | "h2";
  titleId: string;
  leadId: string;
  /** Ao lado do título: o "Fechar" do diálogo. */
  action?: ReactNode;
}

/** Título e frase do login, iguais no diálogo e na página /entrar. */
export function LoginIntro({ level: Heading, titleId, leadId, action }: LoginIntroProps) {
  return (
    <>
      <div className={styles.top}>
        <Heading id={titleId} className={styles.title}>
          {LOGIN_TITLE}
        </Heading>
        {action}
      </div>
      <p id={leadId} className={styles.lead}>
        {LOGIN_LEAD}
      </p>
    </>
  );
}
