"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { requestLoginAction } from "@/app/entrar/actions";
import { Button } from "@/components/ui/Button";
import { EMAIL_MAX_LENGTH } from "@/lib/auth/email";
import {
  INITIAL_LOGIN_REQUEST_STATE,
  LOGIN_REQUEST_ERRORS,
  LOGIN_SENT_HINT,
  type LoginRequestState,
} from "@/lib/auth/login-form";
import { maskEmail } from "@/lib/auth/mask-email";
import styles from "./AuthForm.module.css";
import { MaskedEmail } from "./MaskedEmail";

interface LoginRequestFormProps {
  /** Caminho já validado para voltar depois do login. */
  returnTo: string | null;
}

/**
 * Campo de e-mail e "Enviar link". Enviando, o botão fica ocupado
 * (`aria-busy`); enviado, a região de estado diz para qual e-mail (mascarado)
 * o link foi; com erro, a mensagem fica presa ao campo (`aria-describedby`)
 * e é anunciada. Sem JavaScript, o formulário envia do mesmo jeito.
 */
export function LoginRequestForm({ returnTo }: LoginRequestFormProps) {
  const [state, formAction, pending] = useActionState(
    requestLoginAction,
    INITIAL_LOGIN_REQUEST_STATE,
  );
  const id = useId();
  const fieldId = `${id}-email`;
  const errorId = `${id}-erro`;
  const inputRef = useRef<HTMLInputElement>(null);
  const error = errorOf(state);
  const sent = state.status === "accepted";

  // E-mail recusado: o foco volta ao campo para corrigir. Depende de `state`
  // (um objeto novo a cada envio) para focar também numa segunda recusa.
  useEffect(() => {
    if (state.status === "invalid_email") inputRef.current?.focus();
  }, [state]);

  return (
    <form action={formAction} className={styles.form}>
      <div className={styles.field}>
        <label htmlFor={fieldId} className={styles.label}>
          E-mail
        </label>
        <input
          ref={inputRef}
          id={fieldId}
          name="email"
          type="email"
          required
          maxLength={EMAIL_MAX_LENGTH}
          autoComplete="email"
          defaultValue={state.email}
          aria-invalid={state.status === "invalid_email" || undefined}
          aria-describedby={error === null ? undefined : errorId}
          className={styles.input}
        />
        {error === null ? null : (
          <p id={errorId} role="alert" className={styles.error}>
            {error}
          </p>
        )}
      </div>
      {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
      <Button
        type="submit"
        variant={sent ? "secondary" : "primary"}
        loading={pending}
        loadingText="Enviando..."
      >
        {sent ? "Enviar de novo" : "Enviar link"}
      </Button>
      {/* Sempre na página, vazia até o envio: assim a mensagem nova é anunciada. */}
      <div role="status" className={styles.status}>
        {sent ? <SentMessage email={state.email} /> : null}
      </div>
    </form>
  );
}

function errorOf(state: LoginRequestState): string | null {
  return state.status === "invalid_email" || state.status === "send_failed"
    ? LOGIN_REQUEST_ERRORS[state.status]
    : null;
}

/** "Mandamos o link para fu***@ex***.com." e o que fazer se não chegar. */
function SentMessage({ email }: { email: string }) {
  return (
    <div className={styles.sent}>
      <SentIcon />
      <div className={styles.sentText}>
        <p>
          Mandamos o link para <MaskedEmail value={maskEmail(email)} suffix="." />
        </p>
        <p className={styles.hint}>{LOGIN_SENT_HINT}</p>
      </div>
    </div>
  );
}

function SentIcon() {
  return (
    <svg
      className={styles.sentIcon}
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4.5 12.5 9.5 17.5 19.5 7" />
    </svg>
  );
}
