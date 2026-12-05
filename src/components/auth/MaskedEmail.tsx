import { spokenMaskedEmail } from "@/lib/auth/mask-email";
import styles from "./AuthForm.module.css";

interface MaskedEmailProps {
  /** Já mascarado (veja `maskEmail`): "fu***@ex***.com". */
  value: string;
  /**
   * Pontuação logo depois do e-mail ("." ou "?"). Vai dentro do texto da
   * tela e do falado: solta depois deles, o navegador põe um espaço entre o
   * texto só para leitor de tela e ela ("…ponto com ?").
   */
  suffix?: string;
}

/**
 * O e-mail mascarado: na tela, "fu***@ex***.com"; para o leitor de tela, que
 * leria os asteriscos ou o pedaço como palavra, "f u, parte oculta, arroba e
 * x, parte oculta, ponto com" (veja `spokenMaskedEmail`).
 */
export function MaskedEmail({ value, suffix = "" }: MaskedEmailProps) {
  return (
    <span className={styles.maskedEmail}>
      <span aria-hidden="true">{`${value}${suffix}`}</span>
      <span className={styles.visuallyHidden}>{`${spokenMaskedEmail(value)}${suffix}`}</span>
    </span>
  );
}
