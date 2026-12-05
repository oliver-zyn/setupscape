"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { confirmLoginAction } from "@/app/entrar/actions";
import { Button } from "@/components/ui/Button";
import {
  CLAIM_SETUP_FIELD,
  CLAIM_SETUP_VALUE,
  CONFIRM_LOGIN_REFUSED_MESSAGE,
  INITIAL_CONFIRM_LOGIN_STATE,
} from "@/lib/auth/login-form";
import styles from "./AuthForm.module.css";
import { ExpiredLinkNotice } from "./ExpiredLinkNotice";
import { MaskedEmail } from "./MaskedEmail";

interface ConfirmLoginFormProps {
  token: string;
  /** Já mascarado no servidor (veja maskEmail): o e-mail inteiro não vem para cá. */
  maskedEmail: string;
  /**
   * Este navegador salvou sem conta o setup para onde o login volta: em vez
   * de "Entrar", a tela pergunta se o setup vai para a conta do link.
   */
  offerClaim: boolean;
}

/**
 * O token só é consumido quando a pessoa clica: leitores de e-mail e
 * antivírus abrem links sozinhos (GET) e gastariam o token. O e-mail
 * mascarado mostra em qual conta o link entra, para quem recebeu o link de
 * outra pessoa não entrar na conta dela sem perceber, nem guardar nela o
 * setup salvo neste navegador.
 */
export function ConfirmLoginForm({ token, maskedEmail, offerClaim }: ConfirmLoginFormProps) {
  const [state, formAction, pending] = useActionState(
    confirmLoginAction,
    INITIAL_CONFIRM_LOGIN_STATE,
  );
  const noticeRef = useRef<HTMLDivElement>(null);
  const claimTitleId = useId();
  const invalid = state.status === "invalid_token";

  // Tira o token da barra de endereço e do histórico ao abrir a página. O
  // campo oculto continua levando o token, e a server action é enviada para
  // a URL atual (/entrar/confirmar, que é a mesma página).
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("token")) return;
    url.searchParams.delete("token");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  useEffect(() => {
    if (invalid) noticeRef.current?.focus();
  }, [invalid]);

  if (invalid) return <ExpiredLinkNotice ref={noticeRef} />;

  return (
    <>
      <p className={styles.lead}>
        Você vai entrar como{" "}
        <strong>
          <MaskedEmail value={maskedEmail} />
        </strong>{" "}
        neste navegador.
      </p>
      <p className={styles.message}>
        Não é o seu e-mail? Não entre por este link:{" "}
        <Link href="/entrar">peça um link para o seu</Link>.
      </p>
      <form
        action={formAction}
        className={styles.form}
        aria-labelledby={offerClaim ? claimTitleId : undefined}
      >
        <input type="hidden" name="token" value={token} />
        {offerClaim ? (
          <ClaimChoice titleId={claimTitleId} maskedEmail={maskedEmail} pending={pending} />
        ) : (
          <Button
            type="submit"
            variant="primary"
            loading={pending}
            loadingText="Entrando..."
          >
            Entrar
          </Button>
        )}
        <p role="alert" className={styles.alert}>
          {state.status === "refused" ? CONFIRM_LOGIN_REFUSED_MESSAGE : ""}
        </p>
      </form>
    </>
  );
}

interface ClaimChoiceProps {
  titleId: string;
  maskedEmail: string;
  pending: boolean;
}

/**
 * A pergunta e um botão para cada resposta. Só "Entrar e guardar o setup"
 * manda o campo CLAIM_SETUP_FIELD; "Só entrar" abre a sessão e deixa o setup
 * como está (o "Guardar na minha conta" continua na página dele).
 */
function ClaimChoice({ titleId, maskedEmail, pending }: ClaimChoiceProps) {
  const [claiming, setClaiming] = useState(false);
  return (
    <div className={styles.choices}>
      <h2 id={titleId} className={styles.question}>
        Guardar este setup na conta <MaskedEmail value={maskedEmail} suffix="?" />
      </h2>
      <p className={styles.message}>
        Este navegador salvou o setup sem conta. Guardado na conta, o link não expira.
      </p>
      <div className={styles.answers}>
        <Button
          type="submit"
          variant="primary"
          name={CLAIM_SETUP_FIELD}
          value={CLAIM_SETUP_VALUE}
          disabled={pending && !claiming}
          loading={pending && claiming}
          loadingText="Entrando..."
          onClick={() => setClaiming(true)}
        >
          Entrar e guardar o setup
        </Button>
        <Button
          type="submit"
          variant="secondary"
          disabled={pending && claiming}
          loading={pending && !claiming}
          loadingText="Entrando..."
          onClick={() => setClaiming(false)}
        >
          Só entrar
        </Button>
      </div>
    </div>
  );
}
