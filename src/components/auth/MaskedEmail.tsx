import { spokenMaskedEmail } from "@/lib/auth/mask-email";
import styles from "./AuthForm.module.css";

interface MaskedEmailProps {
  /** Já mascarado (veja `maskEmail`): "fu***@ex***.com". */
  value: string;
  /** Pontuação logo depois do e-mail: solta, o navegador poria um espaço antes dela no texto falado. */
  suffix?: string;
}

/** O e-mail mascarado na tela e, para o leitor de tela, como `spokenMaskedEmail` o soletra. */
export function MaskedEmail({ value, suffix = "" }: MaskedEmailProps) {
  return (
    <span className={styles.maskedEmail}>
      <span aria-hidden="true">{`${value}${suffix}`}</span>
      <span className="visually-hidden">{`${spokenMaskedEmail(value)}${suffix}`}</span>
    </span>
  );
}
