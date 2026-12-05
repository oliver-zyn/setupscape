import type { Ref } from "react";
import { ButtonLink } from "@/components/ui/Button";
import styles from "./AuthForm.module.css";

interface ExpiredLinkNoticeProps {
  /** Para o formulário levar o foco ao aviso quando ele aparece no lugar do botão. */
  ref?: Ref<HTMLDivElement>;
}

/** Link de login vencido, já usado ou quebrado: explica e leva a pedir outro. */
export function ExpiredLinkNotice({ ref }: ExpiredLinkNoticeProps) {
  return (
    <div ref={ref} tabIndex={-1} className={styles.notice} role="alert">
      <p>Este link de acesso venceu, já foi usado ou está incompleto.</p>
      <ButtonLink href="/entrar" variant="primary">
        Pedir um link novo
      </ButtonLink>
    </div>
  );
}
